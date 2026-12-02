const { Op } = require('sequelize');
const { Slot, DoctorProfile } = require('../models');
const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { createSlots } = require('../services/slotService');

function toSlotObject(slot) {
  return { id: slot.id, startTime: slot.startTime, endTime: slot.endTime, status: slot.status };
}

exports.create = asyncHandler(async (req, res) => {
  const { startAt, endAt, slotMinutes } = req.body;
  const slots = await createSlots(req.user.id, { startAt, endAt, slotMinutes });
  res.status(201).json({ success: true, data: { created: slots.length, slots: slots.map(toSlotObject) } });
});

exports.mine = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  const where = { doctorId: req.user.id };
  if (from && to) {
    where.startTime = { [Op.between]: [new Date(from), new Date(to)] };
  } else {
    where.startTime = { [Op.gt]: new Date() };
  }

  const slots = await Slot.findAll({ where, order: [['startTime', 'ASC']], limit: 100 });
  res.json({ success: true, data: slots.map(toSlotObject) });
});

exports.remove = asyncHandler(async (req, res) => {
  const slot = await Slot.findOne({ where: { id: req.params.id, doctorId: req.user.id } });
  if (!slot) throw new AppError('Slot not found', 404);
  if (slot.status === 'booked') throw new AppError('A booked slot cannot be deleted', 400);
  if (new Date(slot.startTime) <= new Date()) throw new AppError('A past slot cannot be deleted', 400);

  await slot.destroy();
  res.json({ success: true, data: { message: 'Slot deleted' } });
});

exports.doctorSlots = asyncHandler(async (req, res) => {
  const { from, to } = req.query;
  if (!from || !to) throw new AppError('from and to are required', 400);

  const profile = await DoctorProfile.findOne({ where: { userId: req.params.id, status: 'approved' } });
  if (!profile) throw new AppError('Doctor not found', 404);

  const now = new Date();

  const slots = await Slot.findAll({
    where: {
      doctorId: req.params.id,
      startTime: { [Op.gt]: now, [Op.between]: [new Date(from), new Date(to)] },
    },
    order: [['startTime', 'ASC']],
  });

  res.json({ success: true, data: slots.map(toSlotObject) });
});
