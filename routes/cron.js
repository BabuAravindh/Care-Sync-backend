const router = require('express').Router();
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { runHoldExpiry } = require('../jobs/holdExpiryJob');
const { runReminders } = require('../jobs/reminderJob');

// Vercel Cron sends "Authorization: Bearer <CRON_SECRET>".
router.use((req, res, next) => {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.authorization !== `Bearer ${secret}`) {
    return next(new AppError('Unauthorized', 401));
  }
  next();
});

router.get('/hold-expiry', asyncHandler(async (req, res) => {
  await runHoldExpiry();
  res.json({ success: true });
}));

router.get('/reminders', asyncHandler(async (req, res) => {
  await runReminders();
  res.json({ success: true });
}));

module.exports = router;
