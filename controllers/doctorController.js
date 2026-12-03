const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { sequelize, User, DoctorProfile } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { calcFee } = require('../utils/fee');
const { getCommission } = require('../services/settings');
const { saveFile, deleteFile } = require('../services/storage');
const {
  validateDoctorRegisterFields,
  validateSpecialization,
  validateFee,
  validateExperienceYears,
  validateBio,
} = require('../utils/validate');

function toDoctorObject(profile, commission) {
  const fees = calcFee(profile.fee, commission.type, commission.value);
  return {
    id: profile.userId,
    name: profile.user.name,
    specialization: profile.specialization,
    experienceYears: profile.experienceYears,
    bio: profile.bio,
    fee: fees.doctorFee,
    commissionType: fees.commissionType,
    commissionValue: fees.commissionValue,
    commissionAmount: fees.commissionAmount,
    totalFee: fees.totalFee,
  };
}

exports.registerDoctor = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('Certificate is required', 400);

  let certificatePath = null;
  try {
    const { name, email, password, specialization, fee, experienceYears, bio } =
      validateDoctorRegisterFields(req.body);

    const existing = await User.findOne({ where: { email } });
    if (existing) throw new AppError('Email already registered', 409);

    const passwordHash = await bcrypt.hash(password, 10);
    certificatePath = await saveFile('certificates', req.file);

    await sequelize.transaction(async (t) => {
      const user = await User.create({ name, email, passwordHash, role: 'doctor' }, { transaction: t });
      await DoctorProfile.create({
        userId: user.id,
        specialization,
        experienceYears,
        bio,
        fee,
        certificatePath,
        status: 'pending',
      }, { transaction: t });
    });

    res.status(201).json({
      success: true,
      data: { message: 'Registration submitted. You can log in after the admin approves your account.' },
    });
  } catch (err) {
    await deleteFile(certificatePath);
    throw err;
  }
});

exports.listDoctors = asyncHandler(async (req, res) => {
  const { search, specialization } = req.query;
  const where = { status: 'approved' };
  if (specialization) where.specialization = { [Op.iLike]: specialization };

  const userWhere = {};
  if (search) userWhere.name = { [Op.iLike]: `%${search}%` };

  const profiles = await DoctorProfile.findAll({
    where,
    include: [{ model: User, as: 'user', attributes: ['id', 'name'], where: userWhere, required: true }],
    limit: 100,
    order: [['userId', 'DESC']],
  });

  const commission = await getCommission();
  res.json({ success: true, data: profiles.map((p) => toDoctorObject(p, commission)) });
});

exports.listSpecializations = asyncHandler(async (req, res) => {
  const rows = await DoctorProfile.findAll({
    where: { status: 'approved' },
    attributes: [[sequelize.fn('DISTINCT', sequelize.col('specialization')), 'specialization']],
    order: [['specialization', 'ASC']],
  });
  res.json({ success: true, data: rows.map((r) => r.specialization) });
});

exports.getDoctor = asyncHandler(async (req, res) => {
  const profile = await DoctorProfile.findOne({
    where: { userId: req.params.id, status: 'approved' },
    include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
  });
  if (!profile) throw new AppError('Doctor not found', 404);

  const commission = await getCommission();
  res.json({ success: true, data: toDoctorObject(profile, commission) });
});

exports.updateMe = asyncHandler(async (req, res) => {
  const profile = req.doctorProfile;
  const { specialization, experienceYears, fee, bio } = req.body;

  if (specialization !== undefined) profile.specialization = validateSpecialization(specialization);
  if (fee !== undefined) profile.fee = validateFee(fee);
  if (experienceYears !== undefined) profile.experienceYears = validateExperienceYears(experienceYears);
  if (bio !== undefined) profile.bio = validateBio(bio);

  await profile.save();

  res.json({
    success: true,
    data: {
      specialization: profile.specialization,
      experienceYears: profile.experienceYears,
      bio: profile.bio,
      fee: Number(profile.fee),
      status: profile.status,
      rejectionReason: profile.rejectionReason,
    },
  });
});
