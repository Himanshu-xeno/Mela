var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get dashboard overview
router.get('/overview', authenticateToken, function(req, res) {
  Promise.all([
    supabase.from('crowd_density').select('count', { count: 'exact', head: true }),
    supabase.from('incidents').select('*', { count: 'exact' }).eq('status', 'active'),
    supabase.from('medical_emergencies').select('*', { count: 'exact' }).eq('status', 'active'),
    supabase.from('lost_persons').select('*', { count: 'exact' }).eq('status', 'missing'),
    supabase.from('boats').select('*', { count: 'exact' }).eq('status', 'active'),
    supabase.from('weather_data').select('*').order('timestamp', { ascending: false }).limit(1)
  ])
    .then(function(results) {
      var crowdData = results[0];
      var incidentsData = results[1];
      var medicalData = results[2];
      var lostPersonsData = results[3];
      var boatsData = results[4];
      var weatherData = results[5];

      res.json({
        success: true,
        data: {
          totalVisitors: crowdData.count || 0,
          activeIncidents: incidentsData.count || 0,
          medicalEmergencies: medicalData.count || 0,
          missingPersons: lostPersonsData.count || 0,
          activeBoats: boatsData.count || 0,
          currentWeather: weatherData.data && weatherData.data[0] ? weatherData.data[0] : null,
          lastUpdated: new Date().toISOString()
        }
      });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get real-time statistics
router.get('/stats', authenticateToken, function(req, res) {
  var timeframe = req.query.timeframe || '24h';
  var timeAgo;

  if (timeframe === '24h') {
    timeAgo = 86400000;
  } else if (timeframe === '7d') {
    timeAgo = 604800000;
  } else if (timeframe === '30d') {
    timeAgo = 2592000000;
  } else {
    timeAgo = 86400000;
  }

  var startDate = new Date(Date.now() - timeAgo).toISOString();

  supabase
    .from('dashboard_stats')
    .select('*')
    .gte('timestamp', startDate)
    .order('timestamp', { ascending: false })
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get alerts for dashboard
router.get('/alerts', authenticateToken, function(req, res) {
  supabase
    .from('alerts')
    .select('*')
    .in('severity', ['critical', 'high'])
    .eq('status', 'active')
    .order('created_at', { ascending: false })
    .limit(10)
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Acknowledge alert
router.patch('/alerts/:id/acknowledge', authenticateToken, function(req, res) {
  supabase
    .from('alerts')
    .update({
      status: 'acknowledged',
      acknowledged_by: req.user.id,
      acknowledged_at: new Date().toISOString()
    })
    .eq('id', req.params.id)
    .select()
    .single()
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get zone-wise statistics
router.get('/zones', authenticateToken, function(req, res) {
  supabase
    .from('zone_statistics')
    .select('*')
    .order('zone_id', { ascending: true })
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

module.exports = router;