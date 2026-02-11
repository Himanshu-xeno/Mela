const express = require('express');
const router = express.Router();
const {
    createBooking,
    getMyBookings,
    getBookingById,
    cancelBooking,
    checkInBooking,
    verifyBookingByCode,
    getAllBookings
} = require('../controllers/booking.controller');
var { verifyToken: authenticateToken } = require('../middleware/auth');

// All routes require authentication
router.use(authenticateToken);

// Booking routes
router.post('/', createBooking);
router.get('/my', getMyBookings);
router.get('/verify/:code', verifyBookingByCode);
router.get('/:id', getBookingById);
router.put('/:id/cancel', cancelBooking);
router.put('/:id/checkin', checkInBooking);

// Admin route
router.get('/', getAllBookings);

module.exports = router;