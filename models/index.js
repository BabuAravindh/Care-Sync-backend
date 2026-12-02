const sequelize = require('../config/db');
const User = require('./User');
const DoctorProfile = require('./DoctorProfile');
const Slot = require('./Slot');
const Appointment = require('./Appointment');
const Prescription = require('./Prescription');
const Notification = require('./Notification');
const Setting = require('./Setting');

User.hasOne(DoctorProfile, { foreignKey: 'userId', as: 'doctorProfile' });
DoctorProfile.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(Slot, { foreignKey: 'doctorId', as: 'slots' });
Slot.belongsTo(User, { foreignKey: 'doctorId', as: 'doctor' });

Appointment.belongsTo(User, { foreignKey: 'userId', as: 'patient' });
Appointment.belongsTo(User, { foreignKey: 'doctorId', as: 'doctor' });
Appointment.belongsTo(Slot, { foreignKey: 'slotId', as: 'slot' });

Appointment.hasOne(Prescription, { foreignKey: 'appointmentId', as: 'prescription' });
Prescription.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment' });

Notification.belongsTo(User, { foreignKey: 'userId', as: 'receiver' });
Notification.belongsTo(Appointment, { foreignKey: 'appointmentId', as: 'appointment' });

module.exports = { sequelize, User, DoctorProfile, Slot, Appointment, Prescription, Notification, Setting };
