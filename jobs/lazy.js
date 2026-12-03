const { runHoldExpiry } = require('./holdExpiryJob');
const { runReminders } = require('./reminderJob');

// Serverless hosting has no always-on process, and Vercel's free plan only allows daily crons.
// So the same jobs also run on demand while the app is being used, at most once per INTERVAL
// per server instance. The daily cron (routes/cron.js) remains as a backstop.
const INTERVAL_MS = 60 * 1000;
const lastRun = {};

function throttled(name, fn) {
  return async (req, res, next) => {
    const now = Date.now();
    if (!lastRun[name] || now - lastRun[name] >= INTERVAL_MS) {
      lastRun[name] = now;
      await fn(); // both jobs swallow and log their own errors
    }
    next();
  };
}

exports.lazyHoldExpiry = throttled('holdExpiry', runHoldExpiry);
exports.lazyReminders = throttled('reminders', runReminders);
