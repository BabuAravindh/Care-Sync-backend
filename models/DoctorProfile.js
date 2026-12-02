const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const DoctorProfile = sequelize.define('DoctorProfile', {
  userId: { type: DataTypes.INTEGER, primaryKey: true },
  specialization: { type: DataTypes.STRING, allowNull: false },
  experienceYears: { type: DataTypes.INTEGER, defaultValue: 0 },
  bio: { type: DataTypes.TEXT, allowNull: true },
  fee: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
  certificatePath: { type: DataTypes.STRING, allowNull: false },
  status: { type: DataTypes.ENUM('pending', 'approved', 'rejected'), defaultValue: 'pending' },
  rejectionReason: { type: DataTypes.STRING, allowNull: true },
}, {
  tableName: 'doctor_profiles',
});

module.exports = DoctorProfile;
