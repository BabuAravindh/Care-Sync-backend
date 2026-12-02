// Vercel serverless entry point. All routes are rewritten here (see vercel.json).
const app = require('../app');
const { ensureReady } = require('../services/bootstrap');

const REQUIRED_ENV = ['JWT_SECRET', 'CLIENT_URL', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'DATABASE_URL'];

module.exports = async (req, res) => {
  const missing = REQUIRED_ENV.filter((key) => !process.env[key]);
  if (missing.length) {
    return res.status(500).json({ success: false, message: `Missing env vars: ${missing.join(', ')}` });
  }
  try {
    await ensureReady();
  } catch (err) {
    console.error('Startup failed:', err);
    return res.status(500).json({ success: false, message: 'Database unavailable' });
  }
  return app(req, res);
};
