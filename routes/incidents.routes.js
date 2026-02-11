var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get all incidents
router.get('/', authenticateToken, function(req, res) {
  var type = req.query.type;
  var status = req.query.status;
  var severity = req.query.severity;
  var zoneId = req.query.zone_id;
  var limit = parseInt(req.query.limit) || 50;
  var offset = parseInt(req.query.offset) || 0;

  var query = supabase
    .from('incidents')
    .select('*', { count: 'exact' });

  if (type) {
    query = query.eq('type', type);
  }
  if (status) {
    query = query.eq('status', status);
  }
  if (severity) {
    query = query.eq('severity', severity);
  }
  if (zoneId) {
    query = query.eq('zone_id', zoneId);
  }

  query
    .order('created_at', { ascending: false })
    .range(offset, offset + limit - 1)
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, data: result.data, count: result.count });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get single incident
router.get('/:id', authenticateToken, function(req, res) {
  supabase
    .from('incidents')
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

// Report new incident
router.post('/', authenticateToken, function(req, res) {
  var incidentData = {
    type: req.body.type,
    title: req.body.title,
    description: req.body.description,
    severity: req.body.severity,
    location: req.body.location,
    zone_id: req.body.zone_id,
    sector_id: req.body.sector_id,
    affected_count: req.body.affected_count,
    images: req.body.images,
    metadata: req.body.metadata,
    latitude: req.body.latitude,
    longitude: req.body.longitude,
    status: 'reported',
    reported_by: req.user.id,
    incident_number: 'INC-' + Date.now(),
    created_at: new Date().toISOString()
  };

  supabase
    .from('incidents')
    .insert([incidentData])
    .select()
    .single()
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }

      // Create alert for high severity incidents
      if (req.body.severity === 'critical' || req.body.severity === 'high') {
        supabase
          .from('alerts')
          .insert([{
            type: 'incident',
            severity: req.body.severity,
            title: req.body.severity.toUpperCase() + ' Incident: ' + req.body.title,
            message: req.body.description,
            incident_id: result.data.id,
            zone_id: req.body.zone_id,
            status: 'active',
            created_at: new Date().toISOString()
          }]);
      }

      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Update incident
router.patch('/:id', authenticateToken, function(req, res) {
  var updateData = {
    updated_at: new Date().toISOString()
  };

  if (req.body.status) {
    updateData.status = req.body.status;
  }
  if (req.body.assigned_to) {
    updateData.assigned_to = req.body.assigned_to;
  }
  if (req.body.resolution_notes) {
    updateData.resolution_notes = req.body.resolution_notes;
  }
  if (req.body.severity) {
    updateData.severity = req.body.severity;
  }

  if (req.body.status === 'resolved') {
    updateData.resolved_at = new Date().toISOString();
    updateData.resolved_by = req.body.resolved_by || req.user.id;
  }

  supabase
    .from('incidents')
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

// Add incident update
router.post('/:id/updates', authenticateToken, function(req, res) {
  var updateData = {
    incident_id: req.params.id,
    update_text: req.body.update_text,
    status_change: req.body.status_change,
    images: req.body.images,
    updated_by: req.user.id,
    created_at: new Date().toISOString()
  };

  supabase
    .from('incident_updates')
    .insert([updateData])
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