var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get all lost person reports
router.get('/', authenticateToken, function(req, res) {
  var status = req.query.status;
  var ageGroup = req.query.age_group;
  var gender = req.query.gender;
  var zoneId = req.query.zone_id;
  var limit = parseInt(req.query.limit) || 50;
  var offset = parseInt(req.query.offset) || 0;

  var query = supabase
    .from('lost_persons')
    .select('*', { count: 'exact' });

  if (status) {
    query = query.eq('status', status);
  }
  if (ageGroup) {
    query = query.eq('age_group', ageGroup);
  }
  if (gender) {
    query = query.eq('gender', gender);
  }
  if (zoneId) {
    query = query.eq('last_seen_zone', zoneId);
  }

  query
    .order('reported_at', { ascending: false })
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

// Get single lost person report
router.get('/:id', authenticateToken, function(req, res) {
  supabase
    .from('lost_persons')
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

// Report lost person
router.post('/', authenticateToken, function(req, res) {
  var age = req.body.age;
  var ageGroup = 'adult';
  if (age < 12) {
    ageGroup = 'child';
  } else if (age >= 60) {
    ageGroup = 'elderly';
  }

  var personData = {
    name: req.body.name,
    age: age,
    age_group: ageGroup,
    gender: req.body.gender,
    description: req.body.description,
    clothing_description: req.body.clothing_description,
    last_seen_location: req.body.last_seen_location,
    last_seen_zone: req.body.last_seen_zone,
    last_seen_time: req.body.last_seen_time,
    guardian_name: req.body.guardian_name,
    guardian_contact: req.body.guardian_contact,
    photo_url: req.body.photo_url,
    identifying_marks: req.body.identifying_marks,
    medical_conditions: req.body.medical_conditions,
    latitude: req.body.latitude,
    longitude: req.body.longitude,
    status: 'missing',
    case_number: 'LP-' + Date.now(),
    reported_by: req.user.id,
    reported_at: new Date().toISOString()
  };

  supabase
    .from('lost_persons')
    .insert([personData])
    .select()
    .single()
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }

      // Create announcement
      supabase
        .from('announcements')
        .insert([{
          type: 'lost_person',
          title: 'Missing Person: ' + req.body.name,
          message: req.body.name + ', Age: ' + age + ', Last seen at ' + req.body.last_seen_location,
          priority: 'high',
          reference_id: result.data.id,
          is_active: true,
          created_by: req.user.id,
          created_at: new Date().toISOString()
        }]);

      res.json({ success: true, data: result.data });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Update lost person status
router.patch('/:id', authenticateToken, function(req, res) {
  var updateData = {
    updated_at: new Date().toISOString()
  };

  if (req.body.status) {
    updateData.status = req.body.status;
  }
  if (req.body.found_location) {
    updateData.found_location = req.body.found_location;
  }
  if (req.body.found_by) {
    updateData.found_by = req.body.found_by;
  }
  if (req.body.reunion_details) {
    updateData.reunion_details = req.body.reunion_details;
  }

  if (req.body.status === 'found') {
    updateData.found_at = new Date().toISOString();
  }
  if (req.body.status === 'reunited') {
    updateData.reunited_at = new Date().toISOString();
  }

  supabase
    .from('lost_persons')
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

// Add sighting
router.post('/:id/sightings', authenticateToken, function(req, res) {
  var sightingData = {
    lost_person_id: req.params.id,
    location: req.body.location,
    zone_id: req.body.zone_id,
    description: req.body.description,
    contact_info: req.body.contact_info,
    latitude: req.body.latitude,
    longitude: req.body.longitude,
    reported_by: req.user.id,
    sighted_at: new Date().toISOString()
  };

  supabase
    .from('person_sightings')
    .insert([sightingData])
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