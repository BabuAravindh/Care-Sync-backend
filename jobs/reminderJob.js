const cron = require('node-cron');
const { Op } = require('sequelize');
const { Notification, Appointment, Slot } = require('../models');

function startReminderJob() {
  cron.schedule('* * * * *', async () => {
    try {
      const now = new Date();
      const due = await Notification.findAll({
        where: { deliveredAt: null, scheduledFor: { [Op.lte]: now } },
        include: [{ model: Appointment, as: 'appointment', include: [{ model: Slot, as: 'slot' }] }],
      });

      const deliver = [];
      const drop = [];
      for (const n of due) {
        const a = n.appointment;
        if (a && a.status === 'booked' && new Date(a.slot.startTime) > now) deliver.push(n.id);
        else drop.push(n.id);
      }
      if (deliver.length) await Notification.update({ deliveredAt: now }, { where: { id: deliver } });
      if (drop.length) await Notification.destroy({ where: { id: drop } });
    } catch (err) {
      console.error('Reminder job failed:', err.message);
    }
  });
}

module.exports = { startReminderJob };
