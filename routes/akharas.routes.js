var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get all akharas
router.get('/', authenticateToken, function(req, res) {
  supabase
    .from('akharas')
    .select('*')
    .order('priority_order', { ascending: true })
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

// Get akhara details
router.get('/:id', authenticateToken, function(req, res) {
  supabase
    .from('akharas')
    .select('*')
    .eq('id', req.params.id)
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

// Update akhara information
router.patch('/:id', authenticateToken, function(req, res) {
  var updateData = {
    current_location: req.body.current_location,
    member_count: req.body.member_count,
    procession_status: req.body.procession_status,
    estimated_arrival: req.body.estimated_arrival,
    special_requirements: req.body.special_requirements,
    updated_at: new Date().toISOString()
  };

  supabase
    .from('akharas')
    .update(updateData)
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

// Schedule akhara procession
router.post('/:id/procession', authenticateToken, function(req, res) {
  var processionData = {
    akhara_id: req.params.id,
    procession_date: req.body.procession_date,
    start_time: req.body.start_time,
    end_time: req.body.end_time,
    route: req.body.route,
    assembly_point: req.body.assembly_point,
    dispersal_point: req.body.dispersal_point,
    expected_participants: req.body.expected_participants,
    status: 'scheduled',
    created_by: req.user.id,
    created_at: new Date().toISOString()
  };

  supabase
    .from('akhara_processions')
    .insert([processionData])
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

// Track akhara movement
router.post('/:id/track', authenticateToken, function(req, res) {
  var trackingData = {
    akhara_id: req.params.id,
    location: req.body.location,
    zone_id: req.body.zone_id,
    member_count: req.body.member_count,
    heading_direction: req.body.heading_direction,
    speed: req.body.speed,
    timestamp: new Date().toISOString()
  };

  supabase
    .from('akhara_tracking')
    .insert([trackingData])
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

module.exports = router;