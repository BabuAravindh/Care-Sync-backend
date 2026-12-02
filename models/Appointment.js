const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Appointment = sequelize.define('Appointment', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  userId: { type: DataTypes.INTEGER, allowNull: false },
  doctorId: { type: DataTypes.INTEGER, allowNull: false },
  slotId: { type: DataTypes.INTEGER, allowNull: false },
  doctorFee: { type: DataTypes.DECIMAL(10, 2) },
  commissionType: { type: DataTypes.STRING },
  commissionValue: { type: DataTypes.DECIMAL(10, 2) },
  commissionAmount: { type: DataTypes.DECIMAL(10, 2) },
  totalFee: { type: DataTypes.DECIMAL(10, 2) },
  status: {
    type: DataTypes.ENUM('pending_payment', 'booked', 'completed', 'cancelled', 'expired'),
    defaultValue: 'pending_payment',
  },
  cancelledAt: { type: DataTypes.DATE, allowNull: true },
  completedAt: { type: DataTypes.DATE, allowNull: true },
  paymentStatus: {
    type: DataTypes.ENUM('unpaid', 'paid', 'refunded', 'refund_failed'),
    defaultValue: 'unpaid',
  },
  paymentExpiresAt: { type: DataTypes.DATE, allowNull: true },
  razorpayOrderId: { type: DataTypes.STRING, allowNull: true },
  razorpayPaymentId: { type: DataTypes.STRING, allowNull: true },
  razorpayRefundId: { type: DataTypes.STRING, allowNull: true },
  paidAt: { type: DataTypes.DATE, allowNull: true },
}, {
  tableName: 'appointments',
});

module.exports = Appointment;
