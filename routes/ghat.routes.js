const express = require('express');
const router = express.Router();
const { getAllGhats, getGhatById } = require('../controllers/ghat.controller');

router.get('/', getAllGhats);
router.get('/:id', getGhatById);

module.exports = router;