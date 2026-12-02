const express = require('express');
const { authenticate, requireRole, requireApprovedDoctor } = require('../middleware/auth');
const {
  create, list, getOne, paymentOrder, cancel,
  rescheduleOptions, reschedule, complete,
} = require('../controllers/appointmentController');
const { create: createPrescription } = require('../controllers/prescriptionController');

const router = express.Router();

router.post('/', authenticate, requireRole('user'), create);
router.get('/', authenticate, requireRole('user', 'doctor'), list);
router.get('/:id', authenticate, requireRole('user', 'doctor'), getOne);
router.post('/:id/payment-order', authenticate, requireRole('user'), paymentOrder);
router.patch('/:id/cancel', authenticate, requireRole('user'), cancel);
router.get('/:id/reschedule-options', authenticate, requireRole('user'), rescheduleOptions);
router.patch('/:id/reschedule', authenticate, requireRole('user'), reschedule);
router.patch('/:id/complete', authenticate, requireRole('doctor'), requireApprovedDoctor, complete);
router.post('/:id/prescription', authenticate, requireRole('doctor'), requireApprovedDoctor, createPrescription);

module.exports = router;
