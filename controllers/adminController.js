const { Op } = require('sequelize');
const { sequelize, User, DoctorProfile, Appointment, Slot } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { sendStoredFile } = require('../services/storage');
const { notify } = require('../services/notification');
const { deactivateAccount } = require('../services/accountService');
const { APPT_INCLUDE, serializeAppointment } = require('../services/appointmentService');

async function runQueuedRefunds(queuedRefunds) {
  if (!queuedRefunds.length) return;
  let refundPayment;
  try {
    ({ refundPayment } = require('../services/razorpay'));
  } catch {
    console.warn('Deactivation produced refunds to process, but the payment service is not available yet:', queuedRefunds);
    return;
  }
  for (const r of queuedRefunds) {
    try {
      const result = await refundPayment(r.paymentId, r.totalFee);
      await require('../models').Appointment.update(
        { paymentStatus: 'refunded', razorpayRefundId: result.id },
        { where: { id: r.appointmentId } }
      );
    } catch (e) {
      console.error('Refund failed during account deactivation:', e.message);
      await require('../models').Appointment.update(
        { paymentStatus: 'refund_failed' },
        { where: { id: r.appointmentId } }
      );
    }
  }
}

exports.listDoctors = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.status) where.status = req.query.status;

  const profiles = await DoctorProfile.findAll({
    where,
    include: [{ model: User, as: 'user', attributes: ['name', 'email', 'isActive', 'createdAt'] }],
    limit: 100,
    order: [['userId', 'DESC']],
  });

  res.json({
    success: true,
    data: profiles.map((p) => ({
      id: p.userId,
      name: p.user.name,
      email: p.user.email,
      specialization: p.specialization,
      experienceYears: p.experienceYears,
      fee: Number(p.fee),
      status: p.status,
      rejectionReason: p.rejectionReason,
      isActive: p.user.isActive,
      createdAt: p.user.createdAt,
    })),
  });
});

exports.approveDoctor = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findByPk(req.params.id);
  if (!profile) throw new AppError('Doctor not found', 404);
  if (profile.status === 'approved') throw new AppError('Doctor is already approved', 400);

  profile.status = 'approved';
  profile.rejectionReason = null;
  await profile.save();

  await notify({ userId: profile.userId, type: 'doctor_approved',
    message: 'Your account was approved. You can now add your slots.' });

  res.json({ success: true, data: { id: profile.userId, status: profile.status } });
});

exports.rejectDoctor = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findByPk(req.params.id);
  if (!profile) throw new AppError('Doctor not found', 404);
  if (profile.status !== 'pending') throw new AppError('Only a pending doctor can be rejected', 400);

  profile.status = 'rejected';
  profile.rejectionReason = req.body.reason || null;
  await profile.save();

  await notify({ userId: profile.userId, type: 'doctor_rejected',
    message: 'Your registration was rejected.' });

  res.json({ success: true, data: { id: profile.userId, status: profile.status } });
});

exports.getCertificate = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findByPk(req.params.id);
  if (!profile) throw new AppError('Doctor not found', 404);
  const sent = await sendStoredFile(res, profile.certificatePath);
  if (!sent) throw new AppError('Certificate file not found', 404);
});

exports.deactivateDoctor = asyncHandler(async (req, res) => {
  await deactivateUser(req, res, 'doctor');
});

exports.deactivateUserAccount = asyncHandler(async (req, res) => {
  await deactivateUser(req, res, 'user');
});

async function deactivateUser(req, res, role) {
  const user = await User.findByPk(req.params.id);
  if (!user) throw new AppError('Account not found', 404);
  if (user.role === 'admin') throw new AppError('Admin accounts cannot be deactivated', 400);
  if (user.role !== role) throw new AppError('Account not found', 404);
  if (!user.isActive) throw new AppError('Account is already deactivated', 400);

  let queuedRefunds = [];
  await sequelize.transaction(async (t) => {
    queuedRefunds = await deactivateAccount(user.id, t);
    user.isActive = false;
    await user.save({ transaction: t });
  });

  await runQueuedRefunds(queuedRefunds);

  res.json({ success: true, data: { id: user.id, isActive: false } });
}

exports.reactivateDoctor = asyncHandler(async (req, res) => {
  await reactivateUser(req, res, 'doctor');
});

exports.reactivateUserAccount = asyncHandler(async (req, res) => {
  await reactivateUser(req, res, 'user');
});

async function reactivateUser(req, res, role) {
  const user = await User.findOne({ where: { id: req.params.id, role } });
  if (!user) throw new AppError('Account not found', 404);
  if (user.isActive) throw new AppError('Account is already active', 400);

  user.isActive = true;
  await user.save();

  res.json({ success: true, data: { id: user.id, isActive: true } });
}

exports.listUsers = asyncHandler(async (req, res) => {
  const where = { role: 'user' };
  if (req.query.includeInactive !== 'true') where.isActive = true;

  const users = await User.findAll({
    where,
    attributes: ['id', 'name', 'email', 'isActive', 'createdAt'],
    limit: 100,
    order: [['id', 'DESC']],
  });

  res.json({ success: true, data: users });
});

exports.getStats = asyncHandler(async (req, res) => {
  const [
    totalUsers, approvedDoctors, pendingDoctors, totalAppointments, booked, completed, cancelled,
  ] = await Promise.all([
    User.count({ where: { role: 'user' } }),
    DoctorProfile.count({ where: { status: 'approved' } }),
    DoctorProfile.count({ where: { status: 'pending' } }),
    Appointment.count(),
    Appointment.count({ where: { status: 'booked' } }),
    Appointment.count({ where: { status: 'completed' } }),
    Appointment.count({ where: { status: 'cancelled' } }),
  ]);

  res.json({
    success: true,
    data: { totalUsers, approvedDoctors, pendingDoctors, totalAppointments, booked, completed, cancelled },
  });
});

exports.listAppointments = asyncHandler(async (req, res) => {
  const where = {};
  if (req.query.status) where.status = req.query.status;

  const appointments = await Appointment.findAll({
    where,
    include: APPT_INCLUDE,
    order: [[{ model: Slot, as: 'slot' }, 'startTime', 'DESC']],
    limit: 100,
  });

  res.json({ success: true, data: appointments.map((a) => serializeAppointment(a, 'admin')) });
});
