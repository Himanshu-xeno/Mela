const { supabase } = require('../config/supabase');
const { asyncHandler } = require('../middleware/errorHandler');

// @desc    Get available slots with filters
// @route   GET /api/slots
// @access  Public
const getAvailableSlots = asyncHandler(async (req, res) => {
    const { ghat_id, date, is_shahi_snan } = req.query;

    let query = supabase
        .from('bathing_slots')
        .select(`
            *,
            ghat:ghats(id, name, name_hindi, ghat_type, crowd_level, is_open_for_bathing)
        `)
        .eq('is_active', true)
        //.gte('date', new Date().toISOString().split('T')[0]) // Only future dates
        .order('date')
        .order('start_time');

    // Apply filters
    if (ghat_id) query = query.eq('ghat_id', ghat_id);
    if (date) query = query.eq('date', date);
    if (is_shahi_snan !== undefined) query = query.eq('is_shahi_snan', is_shahi_snan === 'true');

    const { data, error } = await query;

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    // Add availability info to each slot
    const slotsWithAvailability = data.map(slot => ({
        ...slot,
        available_capacity: slot.capacity - slot.booked_count,
        is_full: slot.booked_count >= slot.capacity,
        availability_percentage: Math.round(((slot.capacity - slot.booked_count) / slot.capacity) * 100),
        priority_available: slot.priority_quota - slot.priority_booked
    }));

    res.json({
        success: true,
        count: data.length,
        data: slotsWithAvailability
    });
});

// @desc    Get single slot details
// @route   GET /api/slots/:id
// @access  Public
const getSlotById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('bathing_slots')
        .select(`
            *,
            ghat:ghats(
                id, name, name_hindi, ghat_type, 
                has_changing_rooms, has_lockers, has_lifeguards,
                water_level, current_strength
            )
        `)
        .eq('id', id)
        .single();

    if (error) {
        return res.status(404).json({
            success: false,
            error: { message: 'Slot not found' }
        });
    }

    res.json({
        success: true,
        data: {
            ...data,
            available_capacity: data.capacity - data.booked_count,
            is_full: data.booked_count >= data.capacity
        }
    });
});

// @desc    Create new slot (Admin only)
// @route   POST /api/slots
// @access  Private/Admin
const createSlot = asyncHandler(async (req, res) => {
    const {
        ghat_id,
        date,
        start_time,
        end_time,
        capacity,
        priority_quota = 0,
        is_shahi_snan = false
    } = req.body;

    // Validation
    if (!ghat_id || !date || !start_time || !end_time || !capacity) {
        return res.status(400).json({
            success: false,
            error: { message: 'ghat_id, date, start_time, end_time, and capacity are required' }
        });
    }

    // Create time_range string
    const time_range = `${start_time}-${end_time}`;

    // Check if slot already exists
    const { data: existingSlot } = await supabase
        .from('bathing_slots')
        .select('id')
        .eq('ghat_id', ghat_id)
        .eq('date', date)
        .eq('time_range', time_range)
        .single();

    if (existingSlot) {
        return res.status(409).json({
            success: false,
            error: { message: 'Slot already exists for this ghat, date, and time' }
        });
    }

    // Create slot
    const { data, error } = await supabase
        .from('bathing_slots')
        .insert([{
            ghat_id,
            date,
            start_time,
            end_time,
            time_range,
            capacity,
            priority_quota,
            is_shahi_snan,
            is_active: true
        }])
        .select()
        .single();

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: 'Failed to create slot' }
        });
    }

    res.status(201).json({
        success: true,
        message: 'Slot created successfully',
        data
    });
});

// @desc    Update slot (Admin only)
// @route   PUT /api/slots/:id
// @access  Private/Admin
const updateSlot = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const updates = req.body;

    // Remove fields that shouldn't be updated directly
    delete updates.id;
    delete updates.created_at;
    delete updates.booked_count;
    delete updates.priority_booked;

    updates.updated_at = new Date().toISOString();

    const { data, error } = await supabase
        .from('bathing_slots')
        .update(updates)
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
        message: 'Slot updated successfully',
        data
    });
});

// @desc    Delete/Deactivate slot (Admin only)
// @route   DELETE /api/slots/:id
// @access  Private/Admin
const deleteSlot = asyncHandler(async (req, res) => {
    const { id } = req.params;

    // Soft delete - just deactivate
    const { data, error } = await supabase
        .from('bathing_slots')
        .update({ 
            is_active: false,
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
        message: 'Slot deactivated successfully',
        data
    });
});

module.exports = {
    getAvailableSlots,
    getSlotById,
    createSlot,
    updateSlot,
    deleteSlot
};