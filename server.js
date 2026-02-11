// server.js
require('dotenv').config();
const express = require('express');
const cors = require('cors');

const routes = require('./routes'); // your API routes
const { errorHandler } = require('./middleware/errorHandler');

// Create Express app
const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging middleware
app.use((req, res, next) => {
    console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
    next();
});

// API Routes
app.use('/api', routes);

// Root endpoint
app.get('/', (req, res) => {
    res.json({
        success: true,
        message: '🕉️ Magh Mela Management API - Sangam Suraksha 2026',
        version: '1.0.0',
        status: 'running',
        endpoints: {
            health: '/api/health',
            auth: '/api/auth',
            notifications: '/api/notifications',
            crowd: '/api/crowd',
            dashboard: '/api/dashboard',
            medical: '/api/medical',
            incidents: '/api/incidents',
            lostPersons: '/api/lost-persons',
            family: '/api/family',
            boats: '/api/boats',
            akharas: '/api/akharas',
            weather: '/api/weather',
            shahiSnan: '/api/shahi-snan',
            announcements: '/api/announcements',
            sectors: '/api/sectors',
            ghats: '/api/ghats',
            sos: '/api/sos'
        }
    });
});

// 404 handler
app.use((req, res) => {
    res.status(404).json({
        success: false,
        error: 'Route not found',
        path: req.path
    });
});

// Error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log('========================================');
    console.log('  🕉️  MAGH MELA MANAGEMENT API SERVER  ');
    console.log('========================================');
    console.log(`  Server running on port: ${PORT}`);
    console.log(`  Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`  API Base URL: http://localhost:${PORT}/api`);
    console.log(`  Health Check: http://localhost:${PORT}/api/health`);
    console.log('========================================');
});

module.exports = app;
