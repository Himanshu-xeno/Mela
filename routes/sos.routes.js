const express = require('express');
const router = express.Router();
const { verifyToken } = require('../middleware/auth');
const { sendSOS } = require('../controllers/sos.controller');

router.post('/', verifyToken, sendSOS);

module.exports = router;
