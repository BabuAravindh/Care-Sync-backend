const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, DoctorProfile } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const toSafeUser = require('../utils/toSafeUser');
const { validateRegisterFields } = require('../utils/validate');

function signToken(user) {
  return jwt.sign(
    { id: user.id, role: user.role },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '1d' }
  );
}

async function loadDoctorProfile(user) {
  if (user.role !== 'doctor') return null;
  const profile = await DoctorProfile.findByPk(user.id);
  if (!profile) return null;
  return {
    specialization: profile.specialization,
    experienceYears: profile.experienceYears,
    bio: profile.bio,
    fee: Number(profile.fee),
    status: profile.status,
    rejectionReason: profile.rejectionReason,
  };
}

exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = validateRegisterFields(req.body);

  const existing = await User.findOne({ where: { email } });
  if (existing) throw new AppError('Email already registered', 409);

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({ name, email, passwordHash, role: 'user' });
  const token = signToken(user);

  res.status(201).json({ success: true, data: { token, user: toSafeUser(user), doctorProfile: null } });
});

exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new AppError('Email and password are required', 400);

  const user = await User.findOne({ where: { email: email.trim().toLowerCase() } });
  const ok = user && user.isActive && (await bcrypt.compare(password, user.passwordHash));
  if (!ok) throw new AppError('Invalid email or password', 401);

  const token = signToken(user);
  const doctorProfile = await loadDoctorProfile(user);

  res.json({ success: true, data: { token, user: toSafeUser(user), doctorProfile } });
});

exports.me = asyncHandler(async (req, res) => {
  const user = await User.findByPk(req.user.id);
  if (!user) throw new AppError('Account not found', 401);

  const doctorProfile = await loadDoctorProfile(user);

  res.json({ success: true, data: { user: toSafeUser(user), doctorProfile } });
});
