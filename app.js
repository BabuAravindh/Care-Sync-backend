const express = require('express');
const cors = require('cors');
const AppError = require('./utils/AppError');
const errorHandler = require('./middleware/errorHandler');
const { lazyHoldExpiry, lazyReminders } = require('./jobs/lazy');

const app = express();

app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

app.get('/api/health', (req, res) => {
  res.json({ success: true, data: { ok: true } });
});

app.use('/api/auth', require('./routes/auth'));
app.use(['/api/doctors', '/api/slots', '/api/appointments', '/api/payments'], lazyHoldExpiry);
app.use(['/api/notifications', '/api/appointments'], lazyReminders);
app.use('/api/doctors', require('./routes/doctors'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/slots', require('./routes/slots'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/prescriptions', require('./routes/prescriptions'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/cron', require('./routes/cron'));

app.use((req, res, next) => next(new AppError('Route not found', 404)));

app.use(errorHandler);

module.exports = app;
