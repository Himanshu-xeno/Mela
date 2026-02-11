var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get all family groups
router.get('/', authenticateToken, function(req, res) {
  var status = req.query.status;
  var limit = parseInt(req.query.limit) || 50;
  var offset = parseInt(req.query.offset) || 0;

  var query = supabase
    .from('family_groups')
    .select('*', { count: 'exact' });

  if (status) {
    query = query.eq('status', status);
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

// Register family group
router.post('/register', authenticateToken, function(req, res) {
  var familyName = req.body.family_name;
  var headName = req.body.head_name;
  var members = req.body.members || [];
  var contactNumber = req.body.contact_number;
  var emergencyContact = req.body.emergency_contact;
  var campLocation = req.body.camp_location;

  var registrationNumber = 'FAM-' + Date.now();

  var familyData = {
    family_name: familyName,
    head_name: headName,
    total_members: members.length,
    contact_number: contactNumber,
    emergency_contact: emergencyContact,
    camp_location: campLocation,
    registration_number: registrationNumber,
    registered_by: req.user.id,
    status: 'active',
    created_at: new Date().toISOString()
  };

  supabase
    .from('family_groups')
    .insert([familyData])
    .select()
    .single()
    .then(function(familyResult) {
      if (familyResult.error) {
        return res.status(500).json({ success: false, error: familyResult.error.message });
      }

      if (members.length === 0) {
        return res.json({ success: true, data: { family: familyResult.data, members: [] } });
      }

      var membersData = [];
      for (var i = 0; i < members.length; i++) {
        var member = members[i];
        membersData.push({
          family_id: familyResult.data.id,
          name: member.name,
          age: member.age,
          gender: member.gender,
          relation: member.relation,
          contact_number: member.contact_number,
          member_number: i + 1,
          wristband_id: 'WB-' + familyResult.data.id + '-' + (i + 1),
          created_at: new Date().toISOString()
        });
      }

      supabase
        .from('family_members')
        .insert(membersData)
        .select()
        .then(function(membersResult) {
          if (membersResult.error) {
            return res.status(500).json({ success: false, error: membersResult.error.message });
          }
          res.json({
            success: true,
            data: {
              family: familyResult.data,
              members: membersResult.data
            }
          });
        });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get family details
router.get('/:id', authenticateToken, function(req, res) {
  Promise.all([
    supabase.from('family_groups').select('*').eq('id', req.params.id).single(),
    supabase.from('family_members').select('*').eq('family_id', req.params.id).order('member_number', { ascending: true })
  ])
    .then(function(results) {
      var familyResult = results[0];
      var membersResult = results[1];

      if (familyResult.error) {
        return res.status(500).json({ success: false, error: familyResult.error.message });
      }

      res.json({
        success: true,
        data: {
          family: familyResult.data,
          members: membersResult.data || []
        }
      });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Track family member
router.post('/track', authenticateToken, function(req, res) {
  var wristbandId = req.body.wristband_id;
  var location = req.body.location;
  var zoneId = req.body.zone_id;

  supabase
    .from('family_members')
    .select('*')
    .eq('wristband_id', wristbandId)
    .single()
    .then(function(memberResult) {
      if (memberResult.error) {
        return res.status(500).json({ success: false, error: memberResult.error.message });
      }

      var trackingData = {
        member_id: memberResult.data.id,
        family_id: memberResult.data.family_id,
        location: location,
        zone_id: zoneId,
        timestamp: new Date().toISOString()
      };

      supabase
        .from('member_tracking')
        .insert([trackingData])
        .select()
        .single()
        .then(function(trackResult) {
          if (trackResult.error) {
            return res.status(500).json({ success: false, error: trackResult.error.message });
          }
          res.json({ success: true, data: trackResult.data });
        });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Create meeting point
router.post('/meeting-points', authenticateToken, function(req, res) {
  var meetingData = {
    family_id: req.body.family_id,
    location: req.body.location,
    zone_id: req.body.zone_id,
    scheduled_time: req.body.scheduled_time,
    notes: req.body.notes,
    status: 'scheduled',
    created_by: req.user.id,
    created_at: new Date().toISOString()
  };

  supabase
    .from('family_meeting_points')
    .insert([meetingData])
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