const jwt = require('jsonwebtoken');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { User, DoctorProfile } = require('../models');

exports.authenticate = asyncHandler(async (req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError('Please log in', 401);

  let payload;
  try { payload = jwt.verify(token, process.env.JWT_SECRET); }
  catch { throw new AppError('Session expired, please log in again', 401); }

  const user = await User.findByPk(payload.id);
  if (!user) throw new AppError('Account not found', 401);
  if (!user.isActive) throw new AppError('Account deactivated', 401);
  req.user = { id: user.id, role: user.role };
  next();
});

exports.requireRole = (...roles) => (req, res, next) =>
  roles.includes(req.user.role)
    ? next()
    : next(new AppError('You do not have access to this action', 403));

exports.requireApprovedDoctor = asyncHandler(async (req, res, next) => {
  const profile = await DoctorProfile.findByPk(req.user.id);
  if (!profile) throw new AppError('Doctor profile not found', 403);
  if (profile.status === 'pending') throw new AppError('Your account is waiting for admin approval', 403);
  if (profile.status === 'rejected') throw new AppError('Your registration was rejected', 403);
  req.doctorProfile = profile;
  next();
});
