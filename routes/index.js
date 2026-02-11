const express = require('express');
const router = express.Router();

// Import all route files
const authRoutes = require('./auth.routes');
const ghatRoutes = require('./ghat.routes');
const slotRoutes = require('./slot.routes');
const bookingRoutes = require('./booking.routes');
const sosRoutes = require('./sos.routes'); 
const notificationRoutes = require('./notifications.routes');
const crowdRoutes = require('./crowd.routes');
const dashboardRoutes = require('./dashboard.routes');
const medicalRoutes = require('./medical.routes');
const incidentsRoutes = require('./incidents.routes');
const lostPersonsRoutes = require('./lost-persons.routes');
const familyRoutes = require('./family.routes');
//const boatsRoutes = require('./boats.routes');
const akharasRoutes = require('./akharas.routes');
const weatherRoutes = require('./weather.routes');
const shahiSnanRoutes = require('./shahi-snan.routes');
const announcementsRoutes = require('./announcements.routes');
//const sectorsRoutes = require('./sectors.routes');
const ghatsRoutes = require('./ghats.routes');

// Mount routes
router.use('/auth', authRoutes);
router.use('/ghats', ghatRoutes);
router.use('/slots', slotRoutes);
router.use('/bookings', bookingRoutes);
router.use('/sos', sosRoutes);
router.use('/notifications', notificationRoutes);
router.use('/crowd', crowdRoutes);
router.use('/dashboard', dashboardRoutes);
router.use('/medical', medicalRoutes);
router.use('/incidents', incidentsRoutes);
router.use('/lost-persons', lostPersonsRoutes);
router.use('/family', familyRoutes);
//router.use('/boats', boatsRoutes);
router.use('/akharas', akharasRoutes);
router.use('/weather', weatherRoutes);
router.use('/shahi-snan', shahiSnanRoutes);
router.use('/announcements', announcementsRoutes);
//router.use('/sectors', sectorsRoutes);
router.use('/ghats', ghatsRoutes);

// Health check
router.get('/health', (req, res) => {
    res.json({
        success: true,
        message: '🕉️ Sangam Suraksha API is running!',
        timestamp: new Date().toISOString(),
        features: {
            auth: '✅ Working',
            ghats: '✅ Working',
            slots: '✅ Working',
            bookings: '✅ Working',
               sos: '✅ Working'

        }
    });
});

module.exports = router;