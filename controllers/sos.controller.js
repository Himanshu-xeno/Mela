const { supabase } = require('../config/supabase');
const { asyncHandler } = require('../middleware/errorHandler');
const { generateSOSCode } = require('../utils/helpers');

// @desc    Send SOS Alert
// @route   POST /api/sos
// @access  Private
const sendSOS = asyncHandler(async (req, res) => {
    const { 
        alert_type, 
        message, 
        latitude, 
        longitude, 
        sector_id, 
        ghat_id,
        location_description 
    } = req.body;

    // Validation
    if (!alert_type) {
        return res.status(400).json({
            success: false,
            error: { message: 'alert_type is required' }
        });
    }

    // Valid alert types
    const validTypes = ['medical', 'security', 'lost_person', 'drowning', 'stampede', 'fire', 'theft', 'other'];
    if (!validTypes.includes(alert_type)) {
        return res.status(400).json({
            success: false,
            error: { message: `alert_type must be one of: ${validTypes.join(', ')}` }
        });
    }

    // Determine priority based on type
    let priority = 'medium';
    if (['drowning', 'stampede', 'fire'].includes(alert_type)) {
        priority = 'critical';
    } else if (['medical', 'security'].includes(alert_type)) {
        priority = 'high';
    }

    // Generate alert code
    const alert_code = generateSOSCode();

    // Create SOS alert
    const { data: alert, error } = await supabase
        .from('sos_alerts')
        .insert([{
            alert_code,
            user_id: req.user.id,
            user_name: req.user.name,
            user_phone: req.user.phone,
            alert_type,
            message,
            latitude,
            longitude,
            sector_id,
            ghat_id,
            location_description,
            priority,
            status: 'sent'
        }])
        .select()
        .single();

    if (error) {
        console.error('SOS creation error:', error);
        return res.status(400).json({
            success: false,
            error: { message: 'Failed to send SOS' }
        });
    }

    // Auto-assign nearest medical resource for medical/drowning alerts
    if (['medical', 'drowning'].includes(alert_type)) {
        const resourceTypes = alert_type === 'drowning' 
            ? ['rescue_boat', 'diver_team'] 
            : ['ambulance', 'first_aid_team'];

        const { data: resources } = await supabase
            .from('medical_resources')
            .select('id, name, type')
            .eq('status', 'available')
            .in('type', resourceTypes)
            .limit(1);

        if (resources && resources.length > 0) {
            // Update medical resource status
            await supabase
                .from('medical_resources')
                .update({ 
                    status: 'busy', 
                    assigned_sos_id: alert.id,
                    assigned_at: new Date().toISOString(),
                    updated_at: new Date().toISOString()
                })
                .eq('id', resources[0].id);

            // Update SOS with assigned resource
            await supabase
                .from('sos_alerts')
                .update({ 
                    assigned_medical_resource_id: resources[0].id,
                    updated_at: new Date().toISOString()
                })
                .eq('id', alert.id);

            console.log(`Auto-assigned ${resources[0].type} ${resources[0].name} to SOS ${alert_code}`);
        }
    }

    res.status(201).json({
        success: true,
        message: '🚨 SOS SENT! Help is on the way!',
        data: {
            alert_code,
            alert_id: alert.id,
            alert_type,
            priority,
            status: 'sent',
            message: 'Emergency services have been notified'
        }
    });
});

// @desc    Get active SOS alerts
// @route   GET /api/sos/active
// @access  Private/Staff
const getActiveAlerts = asyncHandler(async (req, res) => {
    const { data, error } = await supabase
        .from('sos_alerts')
        .select(`
            *,
            sector:sectors(name, sector_number),
            ghat:ghats(name),
            responder:users!sos_alerts_responder_id_fkey(name, phone, role),
            medical_resource:medical_resources(id, name, type, contact_number, status)
        `)
        .in('status', ['sent', 'acknowledged', 'responding', 'on_scene'])
        .order('priority', { ascending: false })
        .order('created_at', { ascending: false });

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        count: data.length,
        data
    });
});

// @desc    Get all SOS alerts (with filters)
// @route   GET /api/sos
// @access  Private/Staff
const getAllAlerts = asyncHandler(async (req, res) => {
    const { status, alert_type, priority, limit = 50 } = req.query;

    let query = supabase
        .from('sos_alerts')
        .select(`
            *,
            sector:sectors(name),
            ghat:ghats(name)
        `)
        .order('created_at', { ascending: false })
        .limit(parseInt(limit));

    if (status) query = query.eq('status', status);
    if (alert_type) query = query.eq('alert_type', alert_type);
    if (priority) query = query.eq('priority', priority);

    const { data, error } = await query;

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        count: data.length,
        data
    });
});

// @desc    Get single SOS alert
// @route   GET /api/sos/:id
// @access  Private/Staff
const getAlertById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('sos_alerts')
        .select(`
            *,
            sector:sectors(name, sector_number),
            ghat:ghats(name, name_hindi),
            responder:users!sos_alerts_responder_id_fkey(name, phone, role),
            medical_resource:medical_resources(name, type, contact_number, team_lead_name)
        `)
        .eq('id', id)
        .single();

    if (error) {
        return res.status(404).json({
            success: false,
            error: { message: 'SOS alert not found' }
        });
    }

    res.json({
        success: true,
        data
    });
});

// @desc    Acknowledge SOS (Staff)
// @route   PUT /api/sos/:id/acknowledge
// @access  Private/Staff
const acknowledgeSOS = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('sos_alerts')
        .update({
            status: 'acknowledged',
            acknowledged_at: new Date().toISOString(),
            acknowledged_by: req.user.id,
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        message: 'SOS acknowledged',
        data
    });
});

// @desc    Mark SOS as responding
// @route   PUT /api/sos/:id/respond
// @access  Private/Staff
const respondToSOS = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('sos_alerts')
        .update({
            status: 'responding',
            responder_id: req.user.id,
            responder_type: req.user.role,
            response_started_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        message: '🚑 Response started. On the way!',
        data
    });
});

// @desc    Resolve SOS
// @route   PUT /api/sos/:id/resolve
// @access  Private/Staff
const resolveSOS = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { resolution_notes } = req.body;

    // Get alert to calculate response time
    const { data: alert } = await supabase
        .from('sos_alerts')
        .select('created_at, assigned_medical_resource_id')
        .eq('id', id)
        .single();

    if (!alert) {
        return res.status(404).json({
            success: false,
            error: { message: 'SOS alert not found' }
        });
    }

    // Calculate response time
    const createdTime = new Date(alert.created_at);
    const resolvedTime = new Date();
    const response_time_seconds = Math.floor((resolvedTime - createdTime) / 1000);

    // Update alert
    const { data, error } = await supabase
        .from('sos_alerts')
        .update({
            status: 'resolved',
            resolved_at: new Date().toISOString(),
            resolved_by: req.user.id,
            resolution_notes,
            response_time_seconds,
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    // Free up medical resource if assigned
    if (alert.assigned_medical_resource_id) {
        await supabase
            .from('medical_resources')
            .update({ 
                status: 'available', 
                assigned_sos_id: null,
                assigned_at: null,
                updated_at: new Date().toISOString()
            })
            .eq('id', alert.assigned_medical_resource_id);
    }

    res.json({
        success: true,
        message: '✅ SOS resolved successfully',
        data: {
            ...data,
            response_time_minutes: Math.floor(response_time_seconds / 60)
        }
    });
});

// @desc    Get my SOS alerts
// @route   GET /api/sos/my
// @access  Private
const getMySOS = asyncHandler(async (req, res) => {
    const { data, error } = await supabase
        .from('sos_alerts')
        .select('*')
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        count: data.length,
        data
    });
});

module.exports = {
    sendSOS,
    getActiveAlerts,
    getAllAlerts,
    getAlertById,
    acknowledgeSOS,
    respondToSOS,
    resolveSOS,
    getMySOS
};