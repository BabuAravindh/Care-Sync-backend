require('dotenv').config();

const REQUIRED_ENV = ['JWT_SECRET', 'CLIENT_URL', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET'];
if (!process.env.DATABASE_URL) REQUIRED_ENV.push('DB_NAME', 'DB_USER', 'DB_PASSWORD');
const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
if (missing.length) {
  console.error(`Missing required .env keys: ${missing.join(', ')}`);
  process.exit(1);
}

const app = require('./app');
const { ensureReady } = require('./services/bootstrap');

const PORT = process.env.PORT || 5000;

async function start() {
  await ensureReady();

  require('./jobs/holdExpiryJob').startHoldExpiryJob();
  require('./jobs/reminderJob').startReminderJob();

  app.listen(PORT, () => console.log(`Server listening on port ${PORT}`));
}

start().catch((err) => {
  console.error('Failed to start the server:', err);
  process.exit(1);
});
