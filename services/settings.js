const { Setting } = require('../models');

const DEFAULTS = {
  app_name: 'MediCare',
  commission_type: 'percent',
  commission_value: '10',
  logo_path: null,
};

async function getSetting(key, t) {
  const row = await Setting.findByPk(key, { transaction: t });
  return row ? row.value : null;
}

async function setSetting(key, value, t) {
  const [row] = await Setting.findOrCreate({ where: { key }, defaults: { value }, transaction: t });
  if (row.value !== value) {
    row.value = value;
    await row.save({ transaction: t });
  }
  return row;
}

async function getCommission(t) {
  const type = (await getSetting('commission_type', t)) ?? DEFAULTS.commission_type;
  const value = Number((await getSetting('commission_value', t)) ?? DEFAULTS.commission_value);
  return { type, value };
}

async function ensureSettings() {
  for (const [key, value] of Object.entries(DEFAULTS)) {
    await Setting.findOrCreate({ where: { key }, defaults: { value } });
  }
}

module.exports = { getSetting, setSetting, getCommission, ensureSettings };
