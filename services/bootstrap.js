const { sequelize } = require('../models');
const { ensureSettings } = require('./settings');

let ready = null;

// One-time DB setup (tables, indexes, default settings). Safe to call on every request:
// it runs once per process/cold start and the result is cached.
function ensureReady() {
  if (!ready) {
    ready = (async () => {
      await sequelize.authenticate();
      await sequelize.sync();
      await sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS uniq_booked_slot
         ON appointments (slot_id) WHERE status IN ('pending_payment','booked')`
      );
      await sequelize.query(
        `CREATE UNIQUE INDEX IF NOT EXISTS uniq_doctor_slot_start
         ON slots (doctor_id, start_time)`
      );
      await ensureSettings();
    })().catch((err) => {
      ready = null; // allow retry on the next request
      throw err;
    });
  }
  return ready;
}

module.exports = { ensureReady };
