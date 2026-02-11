const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// Get current weather
router.get('/current', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('weather_data')
      .select('*')
      .order('timestamp', { ascending: false })
      .limit(1)
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get weather forecast
router.get('/forecast', authenticateToken, async (req, res) => {
  try {
    const { days = 7 } = req.query;
    
    const { data, error } = await supabase
      .from('weather_forecast')
      .select('*')
      .gte('forecast_date', new Date().toISOString())
      .order('forecast_date', { ascending: true })
      .limit(days);
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update weather data
router.post('/update', authenticateToken, async (req, res) => {
  try {
    const {
      temperature,
      humidity,
      wind_speed,
      wind_direction,
      rainfall,
      visibility,
      air_quality_index,
      conditions
    } = req.body;
    
    const { data, error } = await supabase
      .from('weather_data')
      .insert([{
        temperature,
        humidity,
        wind_speed,
        wind_direction,
        rainfall,
        visibility,
        air_quality_index,
        conditions,
        timestamp: new Date().toISOString()
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    // Check for severe weather conditions
    if (wind_speed > 50 || rainfall > 100 || visibility < 500) {
      await supabase
        .from('weather_alerts')
        .insert([{
          type: 'severe_weather',
          severity: 'high',
          title: 'Severe Weather Warning',
          description: `Dangerous weather conditions detected`,
          weather_data: data,
          status: 'active'
        }]);
    }
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create weather alert
router.post('/alerts', authenticateToken, async (req, res) => {
  try {
    const { type, severity, title, description, valid_from, valid_until } = req.body;
    
    const { data, error } = await supabase
      .from('weather_alerts')
      .insert([{
        type,
        severity,
        title,
        description,
        valid_from,
        valid_until,
        status: 'active',
        created_by: req.user.id
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    // Send notifications for high severity alerts
    if (severity === 'critical' || severity === 'high') {
      await supabase
        .from('notifications')
        .insert([{
          type: 'weather_alert',
          priority: 'high',
          title,
          message: description,
          broadcast: true
        }]);
    }
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get active weather alerts
router.get('/alerts/active', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('weather_alerts')
      .select('*')
      .eq('status', 'active')
      .lte('valid_from', new Date().toISOString())
      .gte('valid_until', new Date().toISOString())
      .order('severity', { ascending: false });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get historical weather data
router.get('/history', authenticateToken, async (req, res) => {
  try {
    const { from_date, to_date } = req.query;
    
    let query = supabase
      .from('weather_data')
      .select('*');
    
    if (from_date) query = query.gte('timestamp', from_date);
    if (to_date) query = query.lte('timestamp', to_date);
    
    const { data, error } = await query
      .order('timestamp', { ascending: false });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;