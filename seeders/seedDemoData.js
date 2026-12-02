require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User, DoctorProfile, Slot } = require('../models');

const DEMO_PASSWORD = 'Password123!';

const PATIENTS = [
  { name: 'Aarav Sharma', email: 'aarav.sharma@example.com' },
  { name: 'Diya Patel', email: 'diya.patel@example.com' },
  { name: 'Kabir Singh', email: 'kabir.singh@example.com' },
  { name: 'Ananya Iyer', email: 'ananya.iyer@example.com' },
  { name: 'Rohan Gupta', email: 'rohan.gupta@example.com' },
  { name: 'Ishita Rao', email: 'ishita.rao@example.com' },
];

const DOCTORS = [
  {
    name: 'Dr. Neha Verma',
    email: 'neha.verma@caresync.com',
    specialization: 'Cardiology',
    experienceYears: 12,
    fee: 1200,
    bio: 'Senior cardiologist focused on preventive heart care and interventional cardiology.',
  },
  {
    name: 'Dr. Arjun Mehta',
    email: 'arjun.mehta@caresync.com',
    specialization: 'Dermatology',
    experienceYears: 8,
    fee: 800,
    bio: 'Dermatologist specializing in skin disorders, cosmetic treatments, and pediatric skincare.',
  },
  {
    name: 'Dr. Priya Nair',
    email: 'priya.nair@caresync.com',
    specialization: 'Pediatrics',
    experienceYears: 10,
    fee: 700,
    bio: 'Pediatrician with a decade of experience in child development and immunization care.',
  },
  {
    name: 'Dr. Sanjay Kulkarni',
    email: 'sanjay.kulkarni@caresync.com',
    specialization: 'Orthopedics',
    experienceYears: 15,
    fee: 1500,
    bio: 'Orthopedic surgeon specializing in joint replacement and sports injuries.',
  },
  {
    name: 'Dr. Meera Joshi',
    email: 'meera.joshi@caresync.com',
    specialization: 'Neurology',
    experienceYears: 9,
    fee: 1400,
    bio: 'Neurologist treating migraines, epilepsy, and other neurological disorders.',
  },
  {
    name: 'Dr. Vikram Reddy',
    email: 'vikram.reddy@caresync.com',
    specialization: 'General Medicine',
    experienceYears: 6,
    fee: 500,
    bio: 'General physician providing primary care for common illnesses and chronic conditions.',
  },
];

function nextWeekdaySlots(doctorId) {
  const slots = [];
  const now = new Date();
  for (let day = 1; day <= 5; day++) {
    const date = new Date(now);
    date.setDate(date.getDate() + day);
    for (const hour of [9, 10, 11, 14, 15, 16]) {
      const startTime = new Date(date);
      startTime.setHours(hour, 0, 0, 0);
      const endTime = new Date(startTime);
      endTime.setMinutes(endTime.getMinutes() + 30);
      slots.push({ doctorId, startTime, endTime, status: 'available' });
    }
  }
  return slots;
}

(async () => {
  await sequelize.sync();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  let createdUsers = 0;
  for (const p of PATIENTS) {
    const email = p.email.toLowerCase();
    const existing = await User.findOne({ where: { email } });
    if (!existing) {
      await User.create({ name: p.name, email, role: 'user', passwordHash });
      createdUsers++;
    }
  }

  let createdDoctors = 0;
  let createdSlots = 0;
  for (const d of DOCTORS) {
    const email = d.email.toLowerCase();
    let user = await User.findOne({ where: { email } });
    if (!user) {
      user = await User.create({ name: d.name, email, role: 'doctor', passwordHash });
      createdDoctors++;
    }

    let profile = await DoctorProfile.findOne({ where: { userId: user.id } });
    if (!profile) {
      profile = await DoctorProfile.create({
        userId: user.id,
        specialization: d.specialization,
        experienceYears: d.experienceYears,
        bio: d.bio,
        fee: d.fee,
        certificatePath: 'seed/demo-certificate.pdf',
        status: 'approved',
      });
    }

    const existingSlots = await Slot.count({ where: { doctorId: user.id } });
    if (existingSlots === 0) {
      const slots = nextWeekdaySlots(user.id);
      await Slot.bulkCreate(slots);
      createdSlots += slots.length;
    }
  }

  console.log(`Patients created: ${createdUsers} (skipped ${PATIENTS.length - createdUsers} existing)`);
  console.log(`Doctors created: ${createdDoctors} (skipped ${DOCTORS.length - createdDoctors} existing)`);
  console.log(`Slots created: ${createdSlots}`);
  console.log(`\nAll demo accounts use password: ${DEMO_PASSWORD}`);
  process.exit(0);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
