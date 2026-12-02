const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { Notification, Appointment, Slot } = require('../models');

exports.list = asyncHandler(async (req, res) => {
  const notifications = await Notification.findAll({
    where: { userId: req.user.id, deliveredAt: { [Op.ne]: null } },
    include: [{
      model: Appointment, as: 'appointment', required: false,
      include: [{ model: Slot, as: 'slot', attributes: ['startTime'] }],
    }],
    order: [['deliveredAt', 'DESC']],
    limit: 50,
  });

  const data = notifications.map((n) => ({
    id: n.id,
    type: n.type,
    message: n.message,
    isRead: n.isRead,
    deliveredAt: n.deliveredAt,
    appointmentId: n.appointmentId,
    appointmentStartTime: n.appointment?.slot?.startTime ?? null,
  }));

  res.json({ success: true, data });
});

exports.unreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.count({
    where: { userId: req.user.id, deliveredAt: { [Op.ne]: null }, isRead: false },
  });
  res.json({ success: true, data: { count } });
});

exports.readAll = asyncHandler(async (req, res) => {
  const [updated] = await Notification.update(
    { isRead: true },
    { where: { userId: req.user.id, deliveredAt: { [Op.ne]: null }, isRead: false } }
  );
  res.json({ success: true, data: { updated } });
});

exports.readOne = asyncHandler(async (req, res) => {
  const notification = await Notification.findOne({ where: { id: req.params.id, userId: req.user.id } });
  if (!notification) throw new AppError('Notification not found', 404);
  notification.isRead = true;
  await notification.save();
  res.json({ success: true, data: notification });
});
