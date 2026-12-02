const { Op } = require('sequelize');
const { sequelize, Slot } = require('../models');
const AppError = require('../utils/AppError');

async function createSlots(doctorId, { startAt, endAt, slotMinutes }) {
  const start = new Date(startAt);
  const end = new Date(endAt);
  const len = Number(slotMinutes);

  if (isNaN(start) || isNaN(end)) throw new AppError('Invalid start or end time', 400);
  if (![15, 30, 60].includes(len)) throw new AppError('Slot length must be 15, 30 or 60 minutes', 400);
  if (start <= new Date()) throw new AppError('Start time must be in the future', 400);
  if (end <= start) throw new AppError('End time must be after the start time', 400);

  const rangeMinutes = (end - start) / 60000;
  if (rangeMinutes > 12 * 60) throw new AppError('A range can be at most 12 hours', 400);
  if (rangeMinutes % len !== 0) throw new AppError(`The time range must be a multiple of ${len} minutes`, 400);

  return sequelize.transaction(async (t) => {
    const clash = await Slot.findOne({
      where: { doctorId, startTime: { [Op.lt]: end }, endTime: { [Op.gt]: start } },
      transaction: t,
    });
    if (clash) throw new AppError('These times overlap with your existing slots', 409);

    const rows = [];
    for (let s = start.getTime(); s < end.getTime(); s += len * 60000) {
      rows.push({ doctorId, startTime: new Date(s), endTime: new Date(s + len * 60000) });
    }
    return Slot.bulkCreate(rows, { transaction: t });
  });
}

module.exports = { createSlots };
