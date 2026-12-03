const express = require('express');
const { getSettings, getLogo } = require('../controllers/settingsController');

const router = express.Router();

router.get('/', getSettings);
router.get('/logo', getLogo);

module.exports = router;
