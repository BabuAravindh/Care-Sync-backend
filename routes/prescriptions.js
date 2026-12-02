const express = require('express');
const { authenticate, requireRole, requireApprovedDoctor } = require('../middleware/auth');
const { list } = require('../controllers/prescriptionController');

const router = express.Router();

router.get('/', authenticate, requireRole('user', 'doctor'), async (req, res, next) => {
  if (req.user.role === 'doctor') return requireApprovedDoctor(req, res, next);
  next();
}, list);

module.exports = router;
