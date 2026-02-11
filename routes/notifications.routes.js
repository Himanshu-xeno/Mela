var express = require('express');
var router = express.Router();
var { createClient } = require('@supabase/supabase-js');
var { verifyToken: authenticateToken } = require('../middleware/auth');

var supabaseUrl = process.env.SUPABASE_URL || 'https://placeholder.supabase.co';
var supabaseKey = process.env.SUPABASE_ANON_KEY || 'placeholder-key';
var supabase = createClient(supabaseUrl, supabaseKey);

// Get all notifications
router.get('/', authenticateToken, function(req, res) {
  var userId = req.query.user_id;
  var type = req.query.type;
  var priority = req.query.priority;
  var status = req.query.status;
  var limit = parseInt(req.query.limit) || 50;
  var offset = parseInt(req.query.offset) || 0;

  var query = supabase
    .from('notifications')
    .select('*', { count: 'exact' });

  if (userId) {
    query = query.eq('user_id', userId);
  }
  if (type) {
    query = query.eq('type', type);
  }
  if (priority) {
    query = query.eq('priority', priority);
  }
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
      res.json({
        success: true,
        data: result.data,
        count: result.count,
        pagination: {
          limit: limit,
          offset: offset,
          total: result.count
        }
      });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Get single notification
router.get('/:id', authenticateToken, function(req, res) {
  supabase
    .from('notifications')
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

// Create notification
router.post('/', authenticateToken, function(req, res) {
  var notificationData = {
    title: req.body.title,
    message: req.body.message,
    type: req.body.type,
    priority: req.body.priority || 'medium',
    user_id: req.body.user_id,
    metadata: req.body.metadata,
    status: 'unread',
    created_by: req.user.id,
    created_at: new Date().toISOString()
  };

  supabase
    .from('notifications')
    .insert([notificationData])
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

// Update notification
router.put('/:id', authenticateToken, function(req, res) {
  var updateData = {
    title: req.body.title,
    message: req.body.message,
    type: req.body.type,
    priority: req.body.priority,
    status: req.body.status,
    updated_at: new Date().toISOString()
  };

  supabase
    .from('notifications')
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

// Mark notification as read
router.patch('/:id/read', authenticateToken, function(req, res) {
  supabase
    .from('notifications')
    .update({
      status: 'read',
      read_at: new Date().toISOString()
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

// Delete notification
router.delete('/:id', authenticateToken, function(req, res) {
  supabase
    .from('notifications')
    .delete()
    .eq('id', req.params.id)
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, message: 'Notification deleted successfully' });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

// Bulk send notifications
router.post('/bulk', authenticateToken, function(req, res) {
  var userIds = req.body.user_ids;
  var title = req.body.title;
  var message = req.body.message;
  var type = req.body.type;
  var priority = req.body.priority || 'medium';

  var notifications = [];
  for (var i = 0; i < userIds.length; i++) {
    notifications.push({
      user_id: userIds[i],
      title: title,
      message: message,
      type: type,
      priority: priority,
      status: 'unread',
      created_by: req.user.id,
      created_at: new Date().toISOString()
    });
  }

  supabase
    .from('notifications')
    .insert(notifications)
    .select()
    .then(function(result) {
      if (result.error) {
        return res.status(500).json({ success: false, error: result.error.message });
      }
      res.json({ success: true, data: result.data, count: result.data.length });
    })
    .catch(function(error) {
      res.status(500).json({ success: false, error: error.message });
    });
});

module.exports = router;