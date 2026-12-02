const cron = require('node-cron');
const { Op } = require('sequelize');
const { Appointment } = require('../models');
const { expireAppointment } = require('../services/appointmentService');

function startHoldExpiryJob() {
  cron.schedule('* * * * *', async () => {
    try {
      const stale = await Appointment.findAll({
        where: { status: 'pending_payment', paymentExpiresAt: { [Op.lte]: new Date() } },
        attributes: ['id'],
      });
      for (const a of stale) await expireAppointment(a.id);
    } catch (err) {
      console.error('Hold expiry job failed:', err.message);
    }
  });
}

module.exports = { startHoldExpiryJob };
