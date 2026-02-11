const express = require('express');
const router = express.Router();
const {
    getAvailableSlots,
    getSlotById,
    createSlot,
    updateSlot,
    deleteSlot
} = require('../controllers/slot.controller');
var { verifyToken: authenticateToken } = require('../middleware/auth');

// Public routes
router.get('/', getAvailableSlots);
router.get('/:id', getSlotById);

// Admin only routes
router.post('/', authenticateToken, createSlot);
router.put('/:id', authenticateToken, updateSlot);
router.delete('/:id', authenticateToken, deleteSlot);

module.exports = router;