require('dotenv').config({ quiet: true });
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { sequelize, User, DoctorProfile, Slot, Appointment, Prescription, Notification } = require('../models');
const { getCommission } = require('../services/settings');
const { calcFee } = require('../utils/fee');

const PATIENT = { name: 'CareSync Patient', email: 'caresync.patient@gmail.com' };
const DOCTOR_PASSWORD = 'Password123!';

const DOCTORS = [
  { name: 'Dr. Kavya Menon', email: 'kavya.menon@caresync.com', specialization: 'Gynecology', experienceYears: 11, fee: 1000,
    bio: 'Gynecologist and obstetrician focused on women’s wellness, prenatal care and minimally invasive procedures.' },
  { name: 'Dr. Rahul Bansal', email: 'rahul.bansal@caresync.com', specialization: 'ENT', experienceYears: 7, fee: 700,
    bio: 'ENT specialist treating sinus, hearing and throat disorders in adults and children.' },
  { name: 'Dr. Sneha Pillai', email: 'sneha.pillai@caresync.com', specialization: 'Psychiatry', experienceYears: 13, fee: 1300,
    bio: 'Psychiatrist helping patients with anxiety, depression and sleep disorders through therapy and medication.' },
  { name: 'Dr. Aditya Chopra', email: 'aditya.chopra@caresync.com', specialization: 'Endocrinology', experienceYears: 10, fee: 1100,
    bio: 'Endocrinologist managing diabetes, thyroid conditions and hormonal imbalances.' },
  { name: 'Dr. Farah Khan', email: 'farah.khan@caresync.com', specialization: 'Ophthalmology', experienceYears: 9, fee: 900,
    bio: 'Eye specialist for vision correction, cataract care and routine eye health checks.' },
];

// daysFromNow < 0 => past. Past ones are completed (with prescription), future ones booked.
const APPOINTMENTS = [
  { doctor: 'kavya.menon@caresync.com', daysFromNow: -30, hour: 10, status: 'completed',
    notes: 'Routine wellness visit. Vitals normal. Advised balanced diet, daily iron and calcium, and a follow-up in 6 months.',
    medicines: [{ name: 'Ferrous Ascorbate', dosage: '100 mg once daily after lunch', duration: '60 days' }, { name: 'Calcium + Vitamin D3', dosage: '500 mg once daily', duration: '60 days' }] },
  { doctor: 'rahul.bansal@caresync.com', daysFromNow: -21, hour: 15, status: 'completed',
    notes: 'Acute sinusitis with congestion and mild headache. Steam inhalation twice daily; avoid cold drinks. Review if no relief in 5 days.',
    medicines: [{ name: 'Amoxicillin-Clavulanate 625', dosage: '1 tablet twice daily after food', duration: '5 days' }, { name: 'Cetirizine', dosage: '10 mg at night', duration: '5 days' }, { name: 'Saline nasal spray', dosage: '2 sprays each nostril, 3 times daily', duration: '7 days' }] },
  { doctor: 'aditya.chopra@caresync.com', daysFromNow: -14, hour: 11, status: 'completed',
    notes: 'Fasting sugar slightly elevated (borderline). Lifestyle changes: 30 min walk daily, reduce refined sugar. Repeat HbA1c and thyroid profile in 3 months.',
    medicines: [{ name: 'Metformin SR', dosage: '500 mg once daily with dinner', duration: '90 days' }, { name: 'Vitamin B12', dosage: '1500 mcg once daily', duration: '30 days' }] },
  { doctor: 'farah.khan@caresync.com', daysFromNow: -7, hour: 14, status: 'completed',
    notes: 'Mild digital eye strain and dryness. Follow the 20-20-20 rule, reduce screen brightness at night. Mild refractive change: glasses recommended.',
    medicines: [{ name: 'Carboxymethylcellulose eye drops 0.5%', dosage: '1 drop in each eye, 4 times daily', duration: '14 days' }] },
  { doctor: 'sneha.pillai@caresync.com', daysFromNow: -3, hour: 16, status: 'completed',
    notes: 'Stress-related sleep disturbance. Sleep hygiene counselling given: fixed bedtime, no screens 1 hour before sleep, limit caffeine after 2 pm. Follow-up in 2 weeks.',
    medicines: [{ name: 'Melatonin', dosage: '3 mg 30 minutes before bed', duration: '14 days' }] },
  { doctor: 'rahul.bansal@caresync.com', daysFromNow: 3, hour: 10, status: 'booked' },
  { doctor: 'aditya.chopra@caresync.com', daysFromNow: 6, hour: 11, status: 'booked' },
  { doctor: 'kavya.menon@caresync.com', daysFromNow: -10, hour: 9, status: 'cancelled' },
];

function at(daysFromNow, hour) {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d;
}

(async () => {
  await sequelize.sync();
  const commission = await getCommission();
  const doctorHash = await bcrypt.hash(DOCTOR_PASSWORD, 10);

  // Doctors + profiles + future available slots
  const doctors = {};
  let newDoctors = 0;
  for (const d of DOCTORS) {
    let user = await User.findOne({ where: { email: d.email } });
    if (!user) {
      user = await User.create({ name: d.name, email: d.email, role: 'doctor', passwordHash: doctorHash });
      newDoctors++;
    }
    if (!(await DoctorProfile.findByPk(user.id))) {
      await DoctorProfile.create({
        userId: user.id, specialization: d.specialization, experienceYears: d.experienceYears,
        bio: d.bio, fee: d.fee, certificatePath: 'seed/demo-certificate.pdf', status: 'approved',
      });
    }
    if ((await Slot.count({ where: { doctorId: user.id, status: 'available' } })) === 0) {
      const slots = [];
      for (let day = 1; day <= 7; day++) {
        for (const hour of [9, 10, 11, 14, 15, 16]) {
          const startTime = at(day, hour);
          slots.push({ doctorId: user.id, startTime, endTime: new Date(startTime.getTime() + 30 * 60000), status: 'available' });
        }
      }
      await Slot.bulkCreate(slots);
    }
    doctors[d.email] = { user, fee: d.fee };
  }

  // Patient
  let patient = await User.findOne({ where: { email: PATIENT.email } });
  let patientPassword = null;
  if (!patient) {
    patientPassword = crypto.randomBytes(9).toString('base64url') + '#7';
    patient = await User.create({
      name: PATIENT.name, email: PATIENT.email, role: 'user', passwordHash: await bcrypt.hash(patientPassword, 10),
    });
  }

  // Appointments (each one is skipped if already seeded; the patient's real bookings are left untouched)
  let createdAppts = 0;
  let createdRx = 0;
  {
    for (const a of APPOINTMENTS) {
      const { user: doc, fee } = doctors[a.doctor];
      const startTime = at(a.daysFromNow, a.hour);
      // Reuse the doctor's slot at that time if it exists (unique per doctor+start); skip if already seeded.
      let slot = await Slot.findOne({ where: { doctorId: doc.id, startTime } });
      if (slot && (await Appointment.count({ where: { slotId: slot.id, userId: patient.id } })) > 0) continue;
      if (!slot) {
        slot = await Slot.create({
          doctorId: doc.id, startTime, endTime: new Date(startTime.getTime() + 30 * 60000), status: 'available',
        });
      }
      if (a.status !== 'cancelled') await slot.update({ status: 'booked' });
      const money = calcFee(fee, commission.type, commission.value);
      const paidAt = new Date(startTime.getTime() - 2 * 24 * 3600 * 1000);
      const cancelled = a.status === 'cancelled';
      const appt = await Appointment.create({
        userId: patient.id, doctorId: doc.id, slotId: slot.id, ...money, status: a.status,
        paymentStatus: cancelled ? 'refunded' : 'paid', paidAt,
        completedAt: a.status === 'completed' ? new Date(startTime.getTime() + 30 * 60000) : null,
        cancelledAt: cancelled ? new Date(startTime.getTime() - 24 * 3600 * 1000) : null,
        razorpayOrderId: `seed_order_${crypto.randomBytes(5).toString('hex')}`,
        razorpayPaymentId: `seed_pay_${crypto.randomBytes(5).toString('hex')}`,
      });
      createdAppts++;

      if (a.status === 'completed') {
        await Prescription.create({ appointmentId: appt.id, notes: a.notes, medicines: a.medicines });
        createdRx++;
        await Notification.create({
          userId: patient.id, appointmentId: appt.id, type: 'completed',
          message: `Your appointment with ${doc.name} is completed. A prescription has been added.`,
          scheduledFor: appt.completedAt, deliveredAt: appt.completedAt, isRead: a.daysFromNow < -5,
        });
      } else if (a.status === 'booked') {
        await Notification.create({
          userId: patient.id, appointmentId: appt.id, type: 'reminder_1d',
          message: `Reminder: your appointment with ${doc.name} starts in 1 day.`,
          scheduledFor: new Date(startTime.getTime() - 24 * 3600 * 1000), deliveredAt: null,
        });
      }
    }
  }

  console.log(`Doctors created: ${newDoctors} (of ${DOCTORS.length}), doctor password: ${DOCTOR_PASSWORD}`);
  console.log(`Patient: ${PATIENT.email} ${patientPassword ? `(created) password: ${patientPassword}` : '(already existed, password unchanged)'}`);
  console.log(`Appointments created: ${createdAppts}, prescriptions created: ${createdRx}`);
  process.exit(0);
})().catch((err) => { console.error(err); process.exit(1); });
