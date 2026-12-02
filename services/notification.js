const { Notification } = require('../models');
const { HOUR } = require('../utils/time');

async function notify({ userId, appointmentId = null, type, message, scheduledFor = new Date(), deliverNow = true }, t) {
  return Notification.create(
    { userId, appointmentId, type, message, scheduledFor, deliveredAt: deliverNow ? new Date() : null },
    { transaction: t }
  );
}

const REMINDERS = [
  { type: 'reminder_1d', ms: 24 * HOUR, label: '1 day' },
  { type: 'reminder_1h', ms: 1 * HOUR, label: '1 hour' },
  { type: 'reminder_15m', ms: 15 * 60 * 1000, label: '15 minutes' },
];

async function createReminders(appointment, slot, doctorName, t) {
  const now = Date.now();
  for (const r of REMINDERS) {
    const when = new Date(new Date(slot.startTime).getTime() - r.ms);
    if (when.getTime() > now) {                       // skip reminders already in the past
      await notify({
        userId: appointment.userId, appointmentId: appointment.id, type: r.type,
        message: `Reminder: your appointment with Dr. ${doctorName} starts in ${r.label}.`,
        scheduledFor: when, deliverNow: false,
      }, t);
    }
  }
}

async function deleteUndeliveredReminders(appointmentId, t) {
  await Notification.destroy({ where: { appointmentId, deliveredAt: null }, transaction: t });
}

module.exports = { notify, createReminders, deleteUndeliveredReminders };
