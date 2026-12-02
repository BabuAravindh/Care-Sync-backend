const express = require('express');
const { authenticate, requireRole, requireApprovedDoctor } = require('../middleware/auth');
const { create, mine, remove } = require('../controllers/slotController');

const router = express.Router();

router.use(authenticate, requireRole('doctor'), requireApprovedDoctor);

router.post('/', create);
router.get('/mine', mine);
router.delete('/:id', remove);

module.exports = router;
