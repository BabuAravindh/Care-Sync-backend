const { Op } = require('sequelize');
const { Appointment, Slot } = require('../models');
const { notify, deleteUndeliveredReminders } = require('./notification');

// Appointments where this account is the patient OR the doctor, still open.
async function deactivateAccount(userId, t) {
  const open = await Appointment.findAll({
    where: { [Op.or]: [{ userId }, { doctorId: userId }], status: { [Op.in]: ['pending_payment', 'booked'] } },
    transaction: t, lock: t.LOCK.UPDATE,
  });

  const queuedRefunds = [];

  for (const appt of open) {
    const slot = await Slot.findByPk(appt.slotId, { transaction: t, lock: t.LOCK.UPDATE });

    if (appt.status === 'pending_payment') {
      appt.status = 'cancelled'; appt.cancelledAt = new Date();
      await appt.save({ transaction: t });
      if (slot.status === 'held') { slot.status = 'available'; await slot.save({ transaction: t }); }
      continue;                                        // unpaid: no refund, no notification (R33)
    }

    appt.status = 'cancelled'; appt.cancelledAt = new Date();
    await appt.save({ transaction: t });
    slot.status = 'available'; await slot.save({ transaction: t });
    await deleteUndeliveredReminders(appt.id, t);

    const other = appt.doctorId === userId ? appt.userId : null;  // only notify the patient, R33
    if (other) {
      await notify({ userId: other, appointmentId: appt.id, type: 'account_deactivated',
        message: 'Your appointment was cancelled because the doctor is no longer available on this platform.' }, t);
    }
    if (appt.paymentStatus === 'paid') {
      // queued and refunded after the transaction commits, same pattern as cancelAppointment (R31, Level 5/4B)
      queuedRefunds.push({ appointmentId: appt.id, paymentId: appt.razorpayPaymentId, totalFee: appt.totalFee });
    }
  }
  return queuedRefunds;   // the caller refunds each one after commit, exactly like cancelAppointment in Level 5
}

module.exports = { deactivateAccount };
