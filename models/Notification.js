const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Notification = sequelize.define('Notification', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  appointmentId: { type: DataTypes.INTEGER, allowNull: true },
  type: { type: DataTypes.STRING, allowNull: false },
  message: { type: DataTypes.TEXT, allowNull: false },
  scheduledFor: { type: DataTypes.DATE, allowNull: false },
  deliveredAt: { type: DataTypes.DATE, allowNull: true },
  isRead: { type: DataTypes.BOOLEAN, defaultValue: false },
}, {
  tableName: 'notifications',
});

module.exports = Notification;
