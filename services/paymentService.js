const { Op } = require('sequelize');
const { sequelize, User, Appointment, Slot } = require('../models');
const AppError = require('../utils/AppError');
const { createOrder, refundPayment, verifySignature, toPaise } = require('./razorpay');
const { notify, createReminders } = require('./notification');
const { expireAppointment, getAppointmentForRole } = require('./appointmentService');

async function startPayment(appointmentId) {
  try {
    const appt = await Appointment.findByPk(appointmentId);
    const order = await createOrder(appt.id, appt.totalFee);
    await appt.update({ razorpayOrderId: order.id });
    return { orderId: order.id, amount: order.amount, currency: order.currency, keyId: process.env.RAZORPAY_KEY_ID };
  } catch (err) {
    await expireAppointment(appointmentId);
    throw err;
  }
}

async function getPaymentOrder(userId, appointmentId) {
  const appt = await Appointment.findByPk(appointmentId);
  if (!appt || appt.userId !== userId) throw new AppError('Appointment not found', 404);
  if (appt.status !== 'pending_payment') throw new AppError('This appointment is not waiting for payment', 400);
  if (new Date(appt.paymentExpiresAt) <= new Date()) {
    await expireAppointment(appt.id);
    throw new AppError('Payment time expired. Please book again.', 400);
  }
  return { orderId: appt.razorpayOrderId, amount: toPaise(appt.totalFee), currency: 'INR', keyId: process.env.RAZORPAY_KEY_ID };
}

async function verifyPayment(userId, { appointmentId, orderId, paymentId, signature }) {
  if (!appointmentId || !orderId || !paymentId || !signature) throw new AppError('Missing payment details', 400);

  const found = await Appointment.findByPk(appointmentId);
  if (!found || found.userId !== userId) throw new AppError('Appointment not found', 404);
  if (found.razorpayOrderId !== orderId) throw new AppError('Payment does not match this appointment', 400);
  if (!verifySignature(orderId, paymentId, signature)) throw new AppError('Payment verification failed', 400);

  let late = false;
  await sequelize.transaction(async (t) => {
    const appt = await Appointment.findByPk(appointmentId, { transaction: t, lock: t.LOCK.UPDATE });
    if (appt.status === 'booked' && appt.razorpayPaymentId === paymentId) return; // repeated call: nothing to do

    const slot = await Slot.findByPk(appt.slotId, { transaction: t, lock: t.LOCK.UPDATE });
    const holdOk = appt.status === 'pending_payment' && new Date(appt.paymentExpiresAt) > new Date();

    if (!holdOk) { // late payment (R30)
      late = true;
      if (appt.status === 'pending_payment') { // the hold ran out but the job has not cleaned it yet
        appt.status = 'expired';
        await appt.save({ transaction: t });
        if (slot.status === 'held') { slot.status = 'available'; await slot.save({ transaction: t }); }
      }
      return;
    }

    slot.status = 'booked';
    await slot.save({ transaction: t });
    appt.status = 'booked';
    appt.paymentStatus = 'paid';
    appt.razorpayPaymentId = paymentId;
    appt.paidAt = new Date();
    await appt.save({ transaction: t });

    const doctor = await User.findByPk(appt.doctorId, { transaction: t });
    const patient = await User.findByPk(appt.userId, { transaction: t });
    await notify({ userId: appt.userId, appointmentId: appt.id, type: 'booked',
      message: `Payment received. Your appointment with Dr. ${doctor.name} is booked.` }, t);
    await notify({ userId: appt.doctorId, appointmentId: appt.id, type: 'booked',
      message: `${patient.name} booked an appointment with you.` }, t);
    await createReminders(appt, slot, doctor.name, t);
  });

  if (late) {
    let message = 'Payment arrived after the booking time ended. Your money is being refunded.';
    const only = { id: appointmentId, status: { [Op.in]: ['expired', 'cancelled'] } };
    try {
      const r = await refundPayment(paymentId, found.totalFee);
      await Appointment.update({ paymentStatus: 'refunded', razorpayPaymentId: paymentId, razorpayRefundId: r.id }, { where: only });
    } catch (e) {
      console.error('Late refund failed:', e.message);
      await Appointment.update({ paymentStatus: 'refund_failed', razorpayPaymentId: paymentId }, { where: only });
      message = 'Payment arrived after the booking time ended and the automatic refund failed. Please contact support.';
    }
    throw new AppError(message, 409);
  }
  return getAppointmentForRole(appointmentId, 'user');
}

module.exports = { startPayment, getPaymentOrder, verifyPayment };
