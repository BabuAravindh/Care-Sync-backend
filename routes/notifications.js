const express = require('express');
const { authenticate, requireRole } = require('../middleware/auth');
const { list, unreadCount, readAll, readOne } = require('../controllers/notificationController');

const router = express.Router();

router.use(authenticate, requireRole('user', 'doctor'));

router.get('/', list);
router.get('/unread-count', unreadCount);
router.patch('/read-all', readAll);
router.patch('/:id/read', readOne);

module.exports = router;
