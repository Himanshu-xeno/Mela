const express = require('express');
const router = express.Router();
const { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY
);

// Get all announcements
router.get('/', authenticateToken, async (req, res) => {
  try {
    const { type, priority, zone_id, active, limit = 50, offset = 0 } = req.query;
    
    let query = supabase
      .from('announcements')
      .select('*', { count: 'exact' });
    
    if (type) query = query.eq('type', type);
    if (priority) query = query.eq('priority', priority);
    if (zone_id) query = query.eq('zone_id', zone_id);
    if (active !== undefined) query = query.eq('is_active', active);
    
    const { data, error, count } = await query
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);
    
    if (error) throw error;
    
    res.json({ success: true, data, count });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create announcement
router.post('/', authenticateToken, async (req, res) => {
  try {
    const {
      type,
      title,
      message,
      priority,
      zone_ids,
      languages,
      broadcast_channels,
      schedule_time,
      expiry_time
    } = req.body;
    
    const { data, error } = await supabase
      .from('announcements')
      .insert([{
        type,
        title,
        message,
        priority,
        zone_ids,
        languages: languages || ['hindi', 'english'],
        broadcast_channels,
        schedule_time,
        expiry_time,
        is_active: true,
        created_by: req.user.id
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    // Queue for broadcasting
    if (broadcast_channels.includes('loudspeaker')) {
      await supabase
        .from('broadcast_queue')
        .insert([{
          announcement_id: data.id,
          channel: 'loudspeaker',
          zones: zone_ids,
          scheduled_for: schedule_time || new Date().toISOString(),
          status: 'pending'
        }]);
    }
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Broadcast announcement
router.post('/:id/broadcast', authenticateToken, async (req, res) => {
  try {
    const { channels, zones } = req.body;
    
    const { data: announcement, error: announcementError } = await supabase
      .from('announcements')
      .select('*')
      .eq('id', req.params.id)
      .single();
    
    if (announcementError) throw announcementError;
    
    const broadcasts = channels.map(channel => ({
      announcement_id: req.params.id,
      channel,
      zones: zones || announcement.zone_ids,
      broadcast_at: new Date().toISOString(),
      broadcast_by: req.user.id,
      status: 'broadcasting'
    }));
    
    const { data, error } = await supabase
      .from('announcement_broadcasts')
      .insert(broadcasts)
      .select();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Update announcement
router.patch('/:id', authenticateToken, async (req, res) => {
  try {
    const { is_active, expiry_time } = req.body;
    
    const { data, error } = await supabase
      .from('announcements')
      .update({
        is_active,
        expiry_time,
        updated_at: new Date().toISOString()
      })
      .eq('id', req.params.id)
      .select()
      .single();
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Get broadcast history
router.get('/:id/broadcasts', authenticateToken, async (req, res) => {
  try {
    const { data, error } = await supabase
      .from('announcement_broadcasts')
      .select('*')
      .eq('announcement_id', req.params.id)
      .order('broadcast_at', { ascending: false });
    
    if (error) throw error;
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// Create emergency announcement
router.post('/emergency', authenticateToken, async (req, res) => {
  try {
    const { title, message, zones } = req.body;
    
    const { data, error } = await supabase
      .from('announcements')
      .insert([{
        type: 'emergency',
        title,
        message,
        priority: 'critical',
        zone_ids: zones || ['all'],
        languages: ['hindi', 'english'],
        broadcast_channels: ['loudspeaker', 'sms', 'app'],
        is_active: true,
        created_by: req.user.id
      }])
      .select()
      .single();
    
    if (error) throw error;
    
    // Immediate broadcast
    await supabase
      .from('broadcast_queue')
      .insert([{
        announcement_id: data.id,
        channel: 'all',
        zones: zones || ['all'],
        scheduled_for: new Date().toISOString(),
        status: 'urgent',
        priority: 'critical'
      }]);
    
    res.json({ success: true, data });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

module.exports = router;