const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
const { verifyToken: authenticateToken } = require('../middleware/auth');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// Get all ghats
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { status, type } = req.query;
    
    let query = supabase
      .from('ghats')
      .select('*');
    
    if (status) query = query.eq('status', status);
    if (type) query = query.eq('type', type);
    
    const { data, error } = await query
      .order('ghat_number', { ascending: true });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get ghat details
router.get('/:id', authenticateToken, async (req, res) => {
  try {
    const { data: ghat, error: ghatError } = await supabase
      .from('ghats')
      .select('*')
      .eq('id', req.params.id)
      .single();
    
    if (ghatError) throw ghatError;
    
    // Get current crowd at ghat
    const { data: crowdData } = await supabase
      .from('crowd_density')
      .select('*')
      .eq('ghat_id', req.params.id)
      .order('timestamp', { ascending: false })
      .limit(1)
      .single();
    
    res.json({
      success: true,
      data: {
        ...ghat,
        current_crowd: crowdData
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update ghat status
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const {
      status,
      current_capacity,
      water_level,
      cleanliness_status,
      safety_status
    } = req.body;
    
    const { data, error } = await supabase
      .from('ghats')
      .update({
        status,
        current_capacity,
        water_level,
        cleanliness_status,
        safety_status,
        last_updated: new Date().toISOString()
      })
      .eq('id', req.params.id)
      .select()
      .single();
    
    if (error) throw error;
    
    // Log status change
    await supabase
      .from('ghat_status_logs')
      .insert([{
        ghat_id: req.params.id,
        status,
        water_level,
        updated_by: req.user.id,
        timestamp: new Date().toISOString()
      }]);
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get ghat facilities
router.get('/:id/facilities', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('ghat_facilities')
      .select('*')
      .eq('ghat_id', req.params.id);
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update water quality
router.post('/:id/water-quality', authenticateToken, async (req, res) => {
  try {
    const { ph_level, dissolved_oxygen, turbidity, temperature, coliform_count } = req.body;
    
    const { data, error } = await supabase
      .from('water_quality')
      .insert([{
        ghat_id: req.params.id,
        ph_level,
        dissolved_oxygen,
        turbidity,
        temperature,
        coliform_count,
        quality_status: calculateWaterQualityStatus({ ph_level, dissolved_oxygen, coliform_count }),
        tested_at: new Date().toISOString(),
        tested_by: req.user.id
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Schedule ghat closure
router.post('/:id/schedule-closure', authenticateToken, async (req, res) => {
  try {
    const { closure_start, closure_end, reason, alternate_ghats } = req.body;
    
    const { data, error } = await supabase
      .from('ghat_closures')
      .insert([{
        ghat_id: req.params.id,
        closure_start,
        closure_end,
        reason,
        alternate_ghats,
        status: 'scheduled',
        scheduled_by: req.user.id
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    // Create announcement for closure
    await supabase
      .from('announcements')
      .insert([{
        type: 'ghat_closure',
        title: `Ghat Closure Notice`,
        message: `Ghat will be closed from ${closure_start} to ${closure_end}. Reason: ${reason}`,
        priority: 'high',
        ghat_id: req.params.id
      }]);
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get ghat statistics
router.get('/:id/statistics', authenticateToken, async (req, res) => {
  try {
    const { date = new Date().toISOString() } = req.query;
    
    const { data, error } = await supabase
      .rpc('get_ghat_statistics', {
        p_ghat_id: req.params.id,
        p_date: date
      });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Helper function to calculate water quality status
function calculateWaterQualityStatus({ ph_level, dissolved_oxygen, coliform_count }) {
  if (ph_level >= 6.5 && ph_level <= 8.5 && 
      dissolved_oxygen >= 5 && 
      coliform_count < 500) {
    return 'good';
  } else if (coliform_count > 1000) {
    return 'poor';
  } else {
    return 'moderate';
  }
}

module.exports = router;