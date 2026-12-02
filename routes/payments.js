const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { verify } = require('../controllers/paymentController');

const router = express.Router();

router.post('/verify', authenticate, requireRole('user'), verify);

module.exports = router;
