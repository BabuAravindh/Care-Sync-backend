const { Op } = require('sequelize');
const { sequelize, User, DoctorProfile, Slot, Appointment, Prescription } = require('../models');
const AppError = require('../utils/AppError');
const { hoursUntil } = require('../utils/time');
const { calcFee } = require('../utils/fee');
const { getCommission } = require('../services/settings');
const { notify, createReminders, deleteUndeliveredReminders } = require('./notification');
const { refundPayment } = require('./razorpay');

const HOLD_MINUTES = Number(process.env.HOLD_MINUTES || 10);

const APPT_INCLUDE = [
  { model: Slot, as: 'slot' },
  {
    model: User, as: 'doctor', attributes: ['id', 'name'],
    include: [{ model: DoctorProfile, as: 'doctorProfile', attributes: ['specialization'] }],
  },
  { model: User, as: 'patient', attributes: ['id', 'name'] },
  { model: Prescription, as: 'prescription' },
];

function serializeAppointment(a, role) {
  const hours = hoursUntil(a.slot.startTime);
  return {
    id: a.id, status: a.status,
    doctorFee: Number(a.doctorFee), commissionType: a.commissionType, commissionValue: Number(a.commissionValue),
    commissionAmount: Number(a.commissionAmount), totalFee: Number(a.totalFee),
    paymentStatus: a.paymentStatus, paymentExpiresAt: a.paymentExpiresAt,
    cancelledAt: a.cancelledAt, completedAt: a.completedAt,
    slot: { id: a.slot.id, startTime: a.slot.startTime, endTime: a.slot.endTime },
    doctor: a.doctor ? { id: a.doctor.id, name: a.doctor.name, specialization: a.doctor.doctorProfile?.specialization } : null,
    patient: a.patient ? { id: a.patient.id, name: a.patient.name } : null,
    hasPrescription: !!a.prescription,
    canModify: role === 'user' && a.status === 'booked' && hours >= 24,
    canComplete: role === 'doctor' && a.status === 'booked' && hours <= 0,
  };
}

async function userHasOverlap(userId, slot, excludeAppointmentId = null, t = null) {
  const where = { userId, status: { [Op.in]: ['pending_payment', 'booked'] } };
  if (excludeAppointmentId) where.id = { [Op.ne]: excludeAppointmentId };
  const found = await Appointment.findOne({
    where,
    include: [{
      model: Slot, as: 'slot', required: true,
      where: { startTime: { [Op.lt]: slot.endTime }, endTime: { [Op.gt]: slot.startTime } },
    }],
    transaction: t,
  });
  return !!found;
}

async function bookAppointment(userId, slotId) {
  if (!slotId) throw new AppError('slotId is required', 400);

  return sequelize.transaction(async (t) => {
    const slot = await Slot.findByPk(slotId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!slot) throw new AppError('Slot not found', 404);
    if (slot.status !== 'available') throw new AppError('Slot already booked', 409);
    if (new Date(slot.startTime) <= new Date()) throw new AppError('This slot is in the past', 400);

    const profile = await DoctorProfile.findByPk(slot.doctorId, { transaction: t });
    if (!profile || profile.status !== 'approved') throw new AppError('Doctor is not available', 400);

    if (await userHasOverlap(userId, slot, null, t))
      throw new AppError('You already have an appointment at this time', 409);

    const { type, value } = await getCommission(t);
    const fees = calcFee(profile.fee, type, value);

    slot.status = 'held';
    await slot.save({ transaction: t });

    const appt = await Appointment.create({
      userId, doctorId: slot.doctorId, slotId: slot.id, ...fees,
      status: 'pending_payment', paymentStatus: 'unpaid',
      paymentExpiresAt: new Date(Date.now() + HOLD_MINUTES * 60000),
    }, { transaction: t });

    return appt.id; // no notifications and no reminders yet: they are created after payment (Level 4B)
  });
}

async function expireAppointment(appointmentId) {
  await sequelize.transaction(async (t) => {
    const appt = await Appointment.findByPk(appointmentId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!appt || appt.status !== 'pending_payment') return;
    appt.status = 'expired';
    await appt.save({ transaction: t });
    const slot = await Slot.findByPk(appt.slotId, { transaction: t, lock: t.LOCK.UPDATE });
    if (slot && slot.status === 'held') { slot.status = 'available'; await slot.save({ transaction: t }); }
  });
}

async function getAppointmentForRole(id, role) {
  const appt = await Appointment.findByPk(id, { include: APPT_INCLUDE });
  if (!appt) throw new AppError('Appointment not found', 404);
  return serializeAppointment(appt, role);
}

function assertCanModify(appt, slot) {
  if (appt.status !== 'booked') throw new AppError('Only booked appointments can be changed', 400);
  if (hoursUntil(slot.startTime) < 24)
    throw new AppError('Cannot cancel or reschedule within 24 hours of the appointment', 400);
}

async function cancelAppointment(userId, appointmentId) {
  let refund = null; // set only when a paid appointment is cancelled

  await sequelize.transaction(async (t) => {
    const appt = await Appointment.findByPk(appointmentId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!appt || appt.userId !== userId) throw new AppError('Appointment not found', 404);
    const slot = await Slot.findByPk(appt.slotId, { transaction: t, lock: t.LOCK.UPDATE });

    if (appt.status === 'pending_payment') { // unpaid hold: no 24-hour rule, no refund, no notifications
      appt.status = 'cancelled';
      appt.cancelledAt = new Date();
      await appt.save({ transaction: t });
      if (slot.status === 'held') { slot.status = 'available'; await slot.save({ transaction: t }); }
      return;
    }

    assertCanModify(appt, slot);

    appt.status = 'cancelled';
    appt.cancelledAt = new Date();
    await appt.save({ transaction: t });

    slot.status = 'available';
    await slot.save({ transaction: t });

    await deleteUndeliveredReminders(appt.id, t);

    const doctor = await User.findByPk(appt.doctorId, { transaction: t });
    const patient = await User.findByPk(appt.userId, { transaction: t });
    await notify({ userId: appt.userId, appointmentId: appt.id, type: 'cancelled',
      message: `Your appointment with Dr. ${doctor.name} was cancelled.` }, t);
    await notify({ userId: appt.doctorId, appointmentId: appt.id, type: 'cancelled',
      message: `${patient.name} cancelled the appointment.` }, t);

    if (appt.paymentStatus === 'paid') refund = { paymentId: appt.razorpayPaymentId, totalFee: appt.totalFee };
  });

  if (refund) { // after commit (R31); a failed refund never undoes the cancel
    try {
      const r = await refundPayment(refund.paymentId, refund.totalFee);
      await Appointment.update({ paymentStatus: 'refunded', razorpayRefundId: r.id }, { where: { id: appointmentId } });
    } catch (e) {
      console.error('Refund failed:', e.message);
      await Appointment.update({ paymentStatus: 'refund_failed' }, { where: { id: appointmentId } });
    }
  }
  return getAppointmentForRole(appointmentId, 'user');
}

async function getRescheduleOptions(userId, appointmentId) {
  const appt = await Appointment.findByPk(appointmentId);
  if (!appt || appt.userId !== userId) throw new AppError('Appointment not found', 404);
  const current = await Slot.findByPk(appt.slotId);
  assertCanModify(appt, current);

  const candidates = await Slot.findAll({
    where: { doctorId: appt.doctorId, status: 'available', startTime: { [Op.gt]: current.startTime } },
    order: [['startTime', 'ASC']],
    limit: 50,
  });
  for (const c of candidates) {
    if (!(await userHasOverlap(userId, c, appt.id))) return { currentSlot: current, proposedSlot: c };
  }
  throw new AppError('No other slot available', 404);
}

async function rescheduleAppointment(userId, appointmentId, newSlotId) {
  if (!newSlotId) throw new AppError('newSlotId is required', 400);

  await sequelize.transaction(async (t) => {
    const appt = await Appointment.findByPk(appointmentId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!appt || appt.userId !== userId) throw new AppError('Appointment not found', 404);
    const oldSlot = await Slot.findByPk(appt.slotId, { transaction: t, lock: t.LOCK.UPDATE });
    assertCanModify(appt, oldSlot);

    const newSlot = await Slot.findByPk(newSlotId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!newSlot) throw new AppError('Slot not found', 404);
    if (newSlot.doctorId !== appt.doctorId) throw new AppError('This slot belongs to a different doctor', 400);
    if (newSlot.id === oldSlot.id) throw new AppError('Please choose a different slot', 400);
    if (newSlot.status !== 'available') throw new AppError('Slot already booked', 409);
    if (new Date(newSlot.startTime) <= new Date()) throw new AppError('This slot is in the past', 400);
    if (await userHasOverlap(userId, newSlot, appt.id, t))
      throw new AppError('You already have an appointment at this time', 409);

    oldSlot.status = 'available'; await oldSlot.save({ transaction: t });
    newSlot.status = 'booked';    await newSlot.save({ transaction: t });
    appt.slotId = newSlot.id;     await appt.save({ transaction: t });

    await deleteUndeliveredReminders(appt.id, t);
    const doctor = await User.findByPk(appt.doctorId, { transaction: t });
    const patient = await User.findByPk(appt.userId, { transaction: t });
    await createReminders(appt, newSlot, doctor.name, t);
    await notify({ userId: appt.userId, appointmentId: appt.id, type: 'rescheduled',
      message: `Your appointment with Dr. ${doctor.name} was moved to a new time.` }, t);
    await notify({ userId: appt.doctorId, appointmentId: appt.id, type: 'rescheduled',
      message: `${patient.name} rescheduled the appointment.` }, t);
  });
  return getAppointmentForRole(appointmentId, 'user');
}

async function completeAppointment(doctorId, appointmentId) {
  await sequelize.transaction(async (t) => {
    const appt = await Appointment.findByPk(appointmentId, { transaction: t, lock: t.LOCK.UPDATE });
    if (!appt || appt.doctorId !== doctorId) throw new AppError('Appointment not found', 404);
    if (appt.status !== 'booked') throw new AppError('Only booked appointments can be completed', 400);
    const slot = await Slot.findByPk(appt.slotId, { transaction: t });
    if (new Date() < new Date(slot.startTime))
      throw new AppError('You can complete an appointment only after it starts', 400);

    appt.status = 'completed';
    appt.completedAt = new Date();
    await appt.save({ transaction: t });
    await deleteUndeliveredReminders(appt.id, t);

    await notify({ userId: appt.userId, appointmentId: appt.id, type: 'completed',
      message: 'Your appointment is completed. Any prescription will appear under Prescriptions.' }, t);
  });
  return getAppointmentForRole(appointmentId, 'doctor');
}

module.exports = {
  HOLD_MINUTES,
  APPT_INCLUDE,
  serializeAppointment,
  userHasOverlap,
  bookAppointment,
  expireAppointment,
  getAppointmentForRole,
  assertCanModify,
  cancelAppointment,
  getRescheduleOptions,
  rescheduleAppointment,
  completeAppointment,
};
