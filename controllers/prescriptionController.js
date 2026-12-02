const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { Appointment, Prescription, Slot, User } = require('../models');

const MAX_NOTES = 2000;
const MAX_MEDICINES = 20;
const MAX_FIELD = 100;

function validateMedicines(medicines) {
  if (medicines === undefined || medicines === null) return [];
  if (!Array.isArray(medicines)) throw new AppError('Medicines must be a list', 400);
  if (medicines.length > MAX_MEDICINES) throw new AppError(`At most ${MAX_MEDICINES} medicines are allowed`, 400);

  return medicines.map((m) => {
    const name = (m?.name ?? '').toString().trim();
    if (!name || name.length > MAX_FIELD) {
      throw new AppError(`Each medicine needs a name of up to ${MAX_FIELD} characters`, 400);
    }
    const dosage = m?.dosage !== undefined && m?.dosage !== null ? m.dosage.toString().trim() : undefined;
    if (dosage !== undefined && dosage.length > MAX_FIELD) {
      throw new AppError(`Dosage must be at most ${MAX_FIELD} characters`, 400);
    }
    const duration = m?.duration !== undefined && m?.duration !== null ? m.duration.toString().trim() : undefined;
    if (duration !== undefined && duration.length > MAX_FIELD) {
      throw new AppError(`Duration must be at most ${MAX_FIELD} characters`, 400);
    }
    return { name, ...(dosage ? { dosage } : {}), ...(duration ? { duration } : {}) };
  });
}

exports.create = asyncHandler(async (req, res) => {
  const appt = await Appointment.findByPk(req.params.id);
  if (!appt || appt.doctorId !== req.user.id) throw new AppError('Appointment not found', 404);
  if (appt.status !== 'completed') {
    throw new AppError('Prescription can be added only after the appointment is completed', 400);
  }

  const notes = (req.body.notes ?? '').toString().trim();
  if (!notes || notes.length > MAX_NOTES) {
    throw new AppError(`Notes must be between 1 and ${MAX_NOTES} characters`, 400);
  }
  const medicines = validateMedicines(req.body.medicines);

  const existing = await Prescription.findOne({ where: { appointmentId: appt.id } });
  if (existing) throw new AppError('Prescription already added', 409);

  const prescription = await Prescription.create({ appointmentId: appt.id, notes, medicines });

  res.status(201).json({
    success: true,
    data: {
      id: prescription.id,
      notes: prescription.notes,
      medicines: prescription.medicines,
      createdAt: prescription.createdAt,
    },
  });
});

exports.list = asyncHandler(async (req, res) => {
  const role = req.user.role;
  const apptWhere = role === 'user' ? { userId: req.user.id } : { doctorId: req.user.id };

  const prescriptions = await Prescription.findAll({
    include: [{
      model: Appointment,
      as: 'appointment',
      required: true,
      where: apptWhere,
      include: [
        { model: Slot, as: 'slot', attributes: ['startTime'] },
        { model: User, as: 'doctor', attributes: ['id', 'name'] },
        { model: User, as: 'patient', attributes: ['id', 'name'] },
      ],
    }],
    order: [['createdAt', 'DESC']],
    limit: 100,
  });

  const data = prescriptions.map((p) => ({
    id: p.id,
    notes: p.notes,
    medicines: p.medicines,
    createdAt: p.createdAt,
    appointmentId: p.appointmentId,
    slot: { startTime: p.appointment.slot.startTime },
    doctor: { id: p.appointment.doctor.id, name: p.appointment.doctor.name },
    patient: { id: p.appointment.patient.id, name: p.appointment.patient.name },
  }));

  res.json({ success: true, data });
});
