const express = require('express');
const { authenticate, requireRole, requireApprovedDoctor } = require('../middleware/auth');
const { certificateUpload } = require('../middleware/upload');
const {
  registerDoctor,
  listDoctors,
  listSpecializations,
  getDoctor,
  updateMe,
} = require('../controllers/doctorController');
const { doctorSlots } = require('../controllers/slotController');

const router = express.Router();

// Route order matters: /register and /specializations before /:id
router.post('/register', certificateUpload.single('certificate'), registerDoctor);
router.get('/specializations', authenticate, requireRole('user'), listSpecializations);
router.put('/me', authenticate, requireRole('doctor'), requireApprovedDoctor, updateMe);
router.get('/', authenticate, requireRole('user'), listDoctors);
router.get('/:id/slots', authenticate, requireRole('user'), doctorSlots);
router.get('/:id', authenticate, requireRole('user'), getDoctor);

module.exports = router;
