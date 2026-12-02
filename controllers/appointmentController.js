const { Op } = require('sequelize');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { Appointment, DoctorProfile, Slot } = require('../models');
const {
  APPT_INCLUDE,
  serializeAppointment,
  bookAppointment,
  getAppointmentForRole,
  cancelAppointment,
  getRescheduleOptions,
  rescheduleAppointment,
  completeAppointment,
} = require('../services/appointmentService');
const { startPayment, getPaymentOrder } = require('../services/paymentService');

exports.create = asyncHandler(async (req, res) => {
  const id = await bookAppointment(req.user.id, req.body.slotId);
  const payment = await startPayment(id);
  res.status(201).json({
    success: true,
    data: { appointment: await getAppointmentForRole(id, 'user'), payment },
  });
});

exports.list = asyncHandler(async (req, res) => {
  const role = req.user.role;
  const where = {};
  const hiddenForDoctor = ['pending_payment', 'expired'];

  if (role === 'user') {
    where.userId = req.user.id;
    if (req.query.status) where.status = req.query.status;
  } else if (role === 'doctor') {
    const profile = await DoctorProfile.findByPk(req.user.id);
    if (!profile) throw new AppError('Doctor profile not found', 403);
    if (profile.status === 'pending') throw new AppError('Your account is waiting for admin approval', 403);
    if (profile.status === 'rejected') throw new AppError('Your registration was rejected', 403);
    where.doctorId = req.user.id;
    if (req.query.status) {
      if (hiddenForDoctor.includes(req.query.status)) throw new AppError('Appointment not found', 404);
      where.status = req.query.status;
    } else {
      where.status = { [Op.notIn]: hiddenForDoctor };
    }
  } else {
    throw new AppError('You do not have access to this action', 403);
  }

  const appointments = await Appointment.findAll({
    where,
    include: APPT_INCLUDE,
    order: [[{ model: Slot, as: 'slot' }, 'startTime', 'DESC']],
    limit: 100,
  });

  res.json({ success: true, data: appointments.map((a) => serializeAppointment(a, role)) });
});

exports.getOne = asyncHandler(async (req, res) => {
  const appt = await Appointment.findByPk(req.params.id, { include: APPT_INCLUDE });
  if (!appt) throw new AppError('Appointment not found', 404);

  const role = req.user.role;
  const isOwner = (role === 'user' && appt.userId === req.user.id) ||
    (role === 'doctor' && appt.doctorId === req.user.id);
  if (!isOwner) throw new AppError('Appointment not found', 404);
  if (role === 'doctor' && ['pending_payment', 'expired'].includes(appt.status)) {
    throw new AppError('Appointment not found', 404);
  }

  const data = serializeAppointment(appt, role);
  data.prescription = appt.prescription
    ? { id: appt.prescription.id, notes: appt.prescription.notes, medicines: appt.prescription.medicines, createdAt: appt.prescription.createdAt }
    : null;
  res.json({ success: true, data });
});

exports.paymentOrder = asyncHandler(async (req, res) => {
  const payment = await getPaymentOrder(req.user.id, req.params.id);
  res.json({ success: true, data: payment });
});

exports.cancel = asyncHandler(async (req, res) => {
  const appointment = await cancelAppointment(req.user.id, req.params.id);
  res.json({ success: true, data: appointment });
});

exports.rescheduleOptions = asyncHandler(async (req, res) => {
  const options = await getRescheduleOptions(req.user.id, req.params.id);
  res.json({ success: true, data: options });
});

exports.reschedule = asyncHandler(async (req, res) => {
  const appointment = await rescheduleAppointment(req.user.id, req.params.id, req.body.newSlotId);
  res.json({ success: true, data: appointment });
});

exports.complete = asyncHandler(async (req, res) => {
  const appointment = await completeAppointment(req.user.id, req.params.id);
  res.json({ success: true, data: appointment });
});
