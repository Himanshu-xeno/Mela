const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// Get Shahi Snan schedule
router.get('/schedule', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('shahi_snan_schedule')
      .select(`
        *,
        akharas (
          id,
          name,
          priority_order
        )
      `)
      .order('snan_date', { ascending: true })
      .order('slot_time', { ascending: true });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update Shahi Snan status
router.patch('/:id/status', authenticateToken, async (req, res) => {
  try {
    const { status, actual_start_time, actual_end_time, participants_count } = req.body;
    
    const updateData = {
      status,
      actual_start_time,
      actual_end_time,
      participants_count,
      updated_at: new Date().toISOString()
    };
    
    const { data, error } = await supabase
      .from('shahi_snan_schedule')
      .update(updateData)
      .eq('id', req.params.id)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get preparations checklist
router.get('/preparations', authenticateToken, async (req, res) => {
  try {
    const { snan_date } = req.query;
    
    let query = supabase
      .from('shahi_snan_preparations')
      .select('*');
    
    if (snan_date) query = query.eq('snan_date', snan_date);
    
    const { data, error } = await query
      .order('category', { ascending: true });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update preparation item
router.patch('/preparations/:id', authenticateToken, async (req, res) => {
  try {
    const { status, completed_by, completion_notes } = req.body;
    
    const updateData = {
      status,
      completed_by,
      completion_notes,
      updated_at: new Date().toISOString()
    };
    
    if (status === 'completed') {
      updateData.completed_at = new Date().toISOString();
    }
    
    const { data, error } = await supabase
      .from('shahi_snan_preparations')
      .update(updateData)
      .eq('id', req.params.id)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create crowd management plan
router.post('/crowd-plan', authenticateToken, async (req, res) => {
  try {
    const {
      snan_date,
      expected_crowd,
      barricading_plan,
      entry_points,
      exit_points,
      emergency_exits,
      volunteer_deployment,
      police_deployment
    } = req.body;
    
    const { data, error } = await supabase
      .from('shahi_snan_crowd_plan')
      .insert([{
        snan_date,
        expected_crowd,
        barricading_plan,
        entry_points,
        exit_points,
        emergency_exits,
        volunteer_deployment,
        police_deployment,
        status: 'draft',
        created_by: req.user.id
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Track Shahi Snan progress
router.post('/track', authenticateToken, async (req, res) => {
  try {
    const {
      snan_id,
      akhara_id,
      status,
      current_location,
      estimated_arrival,
      crowd_size
    } = req.body;
    
    const { data, error } = await supabase
      .from('shahi_snan_tracking')
      .insert([{
        snan_id,
        akhara_id,
        status,
        current_location,
        estimated_arrival,
        crowd_size,
        timestamp: new Date().toISOString()
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get live status
router.get('/live-status', authenticateToken, async (req, res) => {
  try {
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
      .from('shahi_snan_schedule')
      .select(`
        *,
        akharas (
          id,
          name,
          current_location,
          member_count
        ),
        shahi_snan_tracking (
          status,
          current_location,
          crowd_size,
          timestamp
        )
      `)
      .eq('snan_date', today)
      .order('slot_time', { ascending: true });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;