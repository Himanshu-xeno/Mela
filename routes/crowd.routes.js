var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get current crowd density
router.get('/density', authenticateToken, function(req, res) {
  var zoneId = req.query.zone_id;
  var sectorId = req.query.sector_id;
  var ghatId = req.query.ghat_id;

  var query = supabase
    .from('crowd_density')
    .select('*');

  if (zoneId) {
    query = query.eq('zone_id', zoneId);
  }
  if (sectorId) {
    query = query.eq('sector_id', sectorId);
  }
  if (ghatId) {
    query = query.eq('ghat_id', ghatId);
  }

  query
    .order('timestamp', { ascending: false })
    .limit(1)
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

// Get all crowd density data
router.get('/density/all', authenticateToken, function(req, res) {
  var limit = parseInt(req.query.limit) || 100;
  var offset = parseInt(req.query.offset) || 0;

  supabase
    .from('crowd_density')
    .select('*', { count: 'exact' })
    .order('timestamp', { ascending: false })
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

// Update crowd density
router.post('/density', authenticateToken, function(req, res) {
  var zoneId = req.body.zone_id;
  var sectorId = req.body.sector_id;
  var ghatId = req.body.ghat_id;
  var density = req.body.density;
  var count = req.body.count;
  var capacity = req.body.capacity;
  var status = req.body.status;
  var latitude = req.body.latitude;
  var longitude = req.body.longitude;

  var percentage = (count / capacity) * 100;

  var densityData = {
    zone_id: zoneId,
    sector_id: sectorId,
    ghat_id: ghatId,
    density: density,
    count: count,
    capacity: capacity,
    status: status,
    percentage: percentage,
    latitude: latitude,
    longitude: longitude,
    timestamp: new Date().toISOString(),
    recorded_by: req.user.id
  };

  supabase
    .from('crowd_density')
    .insert([densityData])
    .select()
    .single()
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }

      // Check for overcrowding and send alerts
      if (percentage > 80) {
        var severity = percentage > 90 ? 'critical' : 'high';
        supabase
          .from('alerts')
          .insert([{
            type: 'crowd_alert',
            severity: severity,
            message: 'High crowd density detected at ' + zoneId,
            metadata: result.data,
            status: 'active',
            created_by: 'system',
            created_at: new Date().toISOString()
          }]);
      }

      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get crowd predictions
router.get('/predictions', authenticateToken, function(req, res) {
  var zoneId = req.query.zone_id;
  var date = req.query.date || new Date().toISOString();

  var query = supabase
    .from('crowd_predictions')
    .select('*')
    .gte('prediction_time', date)
    .order('prediction_time', { ascending: true })
    .limit(24);

  if (zoneId) {
    query = query.eq('zone_id', zoneId);
  }

  query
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

// Get crowd heatmap data
router.get('/heatmap', authenticateToken, function(req, res) {
  var oneHourAgo = new Date(Date.now() - 3600000).toISOString();

  supabase
    .from('crowd_density')
    .select('zone_id, sector_id, ghat_id, density, count, latitude, longitude')
    .gte('timestamp', oneHourAgo)
    .order('timestamp', { ascending: false })
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }

      var heatmapData = [];
      for (var i = 0; i < result.data.length; i++) {
        var item = result.data[i];
        heatmapData.push({
          lat: item.latitude,
          lng: item.longitude,
          weight: item.density
        });
      }

      res.json({ success: true, data: heatmapData });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get crowd flow patterns
router.get('/flow', authenticateToken, function(req, res) {
  var fromZone = req.query.from_zone;
  var toZone = req.query.to_zone;
  var timeframe = req.query.timeframe || '1h';

  var timeAgo;
  if (timeframe === '1h') {
    timeAgo = 3600000;
  } else if (timeframe === '6h') {
    timeAgo = 21600000;
  } else if (timeframe === '24h') {
    timeAgo = 86400000;
  } else {
    timeAgo = 3600000;
  }

  var startTime = new Date(Date.now() - timeAgo).toISOString();

  var query = supabase
    .from('crowd_flow')
    .select('*')
    .gte('timestamp', startTime)
    .order('timestamp', { ascending: false });

  if (fromZone) {
    query = query.eq('from_zone', fromZone);
  }
  if (toZone) {
    query = query.eq('to_zone', toZone);
  }

  query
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

// Record crowd flow
router.post('/flow', authenticateToken, function(req, res) {
  var flowData = {
    from_zone: req.body.from_zone,
    to_zone: req.body.to_zone,
    count: req.body.count,
    direction: req.body.direction,
    speed: req.body.speed,
    timestamp: new Date().toISOString(),
    recorded_by: req.user.id
  };

  supabase
    .from('crowd_flow')
    .insert([flowData])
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