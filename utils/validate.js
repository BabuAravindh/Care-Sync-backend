const AppError = require('./AppError');

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateRegisterFields({ name, email, password }) {
  if (!name || name.trim().length < 2 || name.trim().length > 50) {
    throw new AppError('Name must be between 2 and 50 characters', 400);
  }
  if (!email || !EMAIL_RE.test(email.trim())) {
    throw new AppError('Please enter a valid email address', 400);
  }
  if (!password || password.length < 6) {
    throw new AppError('Password must be at least 6 characters', 400);
  }
  return { name: name.trim(), email: email.trim().toLowerCase(), password };
}

function validateSpecialization(specialization) {
  const value = (specialization ?? '').toString().trim();
  if (value.length < 2 || value.length > 100) {
    throw new AppError('Specialization must be between 2 and 100 characters', 400);
  }
  return value;
}

function validateFee(fee) {
  const value = Number(fee);
  if (fee === undefined || fee === null || fee === '' || Number.isNaN(value) || value < 0) {
    throw new AppError('Fee must be a number of 0 or more', 400);
  }
  return value;
}

function validateExperienceYears(experienceYears) {
  if (experienceYears === undefined || experienceYears === null || experienceYears === '') return 0;
  const value = Number(experienceYears);
  if (!Number.isInteger(value) || value < 0) {
    throw new AppError('Experience years must be a whole number of 0 or more', 400);
  }
  return value;
}

function validateBio(bio) {
  if (bio === undefined || bio === null || bio === '') return null;
  const value = bio.toString();
  if (value.length > 1000) throw new AppError('Bio must be at most 1000 characters', 400);
  return value;
}

function validateDoctorRegisterFields(body) {
  const { name, email, password } = validateRegisterFields(body);
  const specialization = validateSpecialization(body.specialization);
  const fee = validateFee(body.fee);
  const experienceYears = validateExperienceYears(body.experienceYears);
  const bio = validateBio(body.bio);
  return { name, email, password, specialization, fee, experienceYears, bio };
}

module.exports = {
  validateRegisterFields,
  validateSpecialization,
  validateFee,
  validateExperienceYears,
  validateBio,
  validateDoctorRegisterFields,
  EMAIL_RE,
};
