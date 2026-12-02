require('dotenv').config();

const REQUIRED_ENV = ['DB_NAME', 'DB_USER', 'DB_PASSWORD', 'JWT_SECRET', 'CLIENT_URL', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'];
const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required .env keys: ${missing.join(', ')}`);
  process.exit(1);
}

const app = require('./app');
const { sequelize } = require('./models');
const { ensureSettings } = require('./services/settings');

const PORT = process.env.PORT || 5000;

async function start() {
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

  require('./jobs/holdExpiryJob').startHoldExpiryJob();
  require('./jobs/reminderJob').startReminderJob();

  app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start the server:', err);
  process.exit(1);
});
