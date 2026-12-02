const { DataTypes } = require('sequelize');
const sequelize = require('../config/db');

const Prescription = sequelize.define('Prescription', {
  id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  appointmentId: { type: DataTypes.INTEGER, allowNull: false, unique: true },
  notes: { type: DataTypes.TEXT, allowNull: false },
  medicines: { type: DataTypes.JSONB, defaultValue: [] },
}, {
  tableName: 'prescriptions',
});

module.exports = Prescription;
