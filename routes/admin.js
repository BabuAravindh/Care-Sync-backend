const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { logoUpload } = require('../middleware/upload');
const {
  listDoctors,
  approveDoctor,
  rejectDoctor,
  getCertificate,
  deactivateDoctor,
  reactivateDoctor,
  listUsers,
  deactivateUserAccount,
  reactivateUserAccount,
  listAppointments,
  getStats,
} = require('../controllers/adminController');
const { updateSettings } = require('../controllers/settingsController');

const router = express.Router();

router.use(authenticate, requireRole('admin'));

router.get('/doctors', listDoctors);
router.patch('/doctors/:id/approve', approveDoctor);
router.patch('/doctors/:id/reject', rejectDoctor);
router.get('/doctors/:id/certificate', getCertificate);
router.patch('/doctors/:id/deactivate', deactivateDoctor);
router.patch('/doctors/:id/reactivate', reactivateDoctor);

router.get('/users', listUsers);
router.patch('/users/:id/deactivate', deactivateUserAccount);
router.patch('/users/:id/reactivate', reactivateUserAccount);

router.put('/settings', logoUpload.single('logo'), updateSettings);

router.get('/appointments', listAppointments);
router.get('/stats', getStats);

module.exports = router;
