const { supabase } = require('../config/supabase');
const { asyncHandler } = require('../middleware/errorHandler');
const { generateBookingCode } = require('../utils/helpers');
const { generateQRDataURL } = require('../utils/qrGenerator');

// @desc    Create new booking
// @route   POST /api/bookings
// @access  Private
const createBooking = asyncHandler(async (req, res) => {
    const { slot_id, number_of_people = 1, use_priority = false } = req.body;
    const user_id = req.user.id;

    console.log('Creating booking for user:', user_id, 'slot:', slot_id);

    // Validation
    if (!slot_id) {
        return res.status(400).json({
            success: false,
            error: { message: 'slot_id is required' }
        });
    }

    if (number_of_people < 1 || number_of_people > 10) {
        return res.status(400).json({
            success: false,
            error: { message: 'number_of_people must be between 1 and 10' }
        });
    }

    // Get slot details
    const { data: slot, error: slotError } = await supabase
        .from('bathing_slots')
        .select('*')
        .eq('id', slot_id)
        .single();

    if (slotError || !slot) {
        console.error('Slot fetch error:', slotError);
        return res.status(404).json({
            success: false,
            error: { message: 'Slot not found' }
        });
    }

    console.log('Slot found:', slot);

    // Get ghat details
    const { data: ghat, error: ghatError } = await supabase
        .from('ghats')
        .select('id, name, name_hindi, sector_id')
        .eq('id', slot.ghat_id)
        .single();

    if (ghatError || !ghat) {
        console.error('Ghat fetch error:', ghatError);
        return res.status(404).json({
            success: false,
            error: { message: 'Ghat not found' }
        });
    }

    console.log('Ghat found:', ghat);

    // Check if slot is active
    if (!slot.is_active) {
        return res.status(400).json({
            success: false,
            error: { message: 'This slot is no longer available' }
        });
    }

    // Check if user already has a booking for this slot
    const { data: existingBooking } = await supabase
        .from('bookings')
        .select('id')
        .eq('user_id', user_id)
        .eq('slot_id', slot_id)
        .eq('status', 'active')
        .maybeSingle();

    if (existingBooking) {
        return res.status(400).json({
            success: false,
            error: { message: 'You already have an active booking for this slot' }
        });
    }

    // Check capacity
    const requiredCapacity = parseInt(number_of_people);
    const currentBooked = slot.booked_count || 0;
    const availableCapacity = slot.capacity - currentBooked;

    if (requiredCapacity > availableCapacity) {
        return res.status(400).json({
            success: false,
            error: { message: `Only ${availableCapacity} spots available in this slot` }
        });
    }

    // Simple priority check
    let is_priority = false;
    let priority_reason = null;

    if (use_priority && req.user.priority_category) {
        const priorityCategories = ['elderly', 'disabled', 'women_children', 'vip'];
        if (priorityCategories.includes(req.user.priority_category)) {
            is_priority = true;
            priority_reason = req.user.priority_category;
        }
    }

    // Generate booking code
    const booking_code = generateBookingCode();
    console.log('Generated booking code:', booking_code);

    // Prepare booking data
    const bookingData = {
        booking_code,
        user_id,
        slot_id,
        ghat_id: slot.ghat_id,
        number_of_people: requiredCapacity,
        is_priority,
        priority_reason,
        status: 'active'
    };

    console.log('Inserting booking:', bookingData);

    // Create booking
    const { data: booking, error: bookingError } = await supabase
        .from('bookings')
        .insert([bookingData])
        .select()
        .single();

    if (bookingError) {
        console.error('Booking insert error:', bookingError);
        return res.status(400).json({
            success: false,
            error: { 
                message: 'Failed to create booking', 
                details: bookingError.message,
                hint: bookingError.hint
            }
        });
    }

    console.log('Booking created:', booking);

    // Update slot counts
    const newBookedCount = currentBooked + requiredCapacity;
    const updateData = {
        booked_count: newBookedCount,
        updated_at: new Date().toISOString()
    };

    if (newBookedCount >= slot.capacity) {
        updateData.is_full = true;
    }

    const { error: slotUpdateError } = await supabase
        .from('bathing_slots')
        .update(updateData)
        .eq('id', slot_id);

    if (slotUpdateError) {
        console.error('Slot update error:', slotUpdateError);
    }

    // Generate QR code
    const qrData = {
        type: 'BOOKING',
        booking_code,
        ghat_id: slot.ghat_id,
        ghat_name: ghat.name,
        slot_id,
        user_id,
        user_name: req.user.name,
        date: slot.date,
        time_range: slot.time_range,
        number_of_people: requiredCapacity,
        is_priority
    };

    let qr_code;
    try {
        qr_code = await generateQRDataURL(qrData);
        console.log('QR code generated successfully');
    } catch (qrError) {
        console.error('QR generation error:', qrError);
        qr_code = null;
    }

    // Update booking with QR
    if (qr_code) {
        await supabase
            .from('bookings')
            .update({ qr_code })
            .eq('id', booking.id);
    }

    res.status(201).json({
        success: true,
        message: '🎫 Booking confirmed! Har Har Gange! 🙏',
        data: {
            booking: {
                ...booking,
                qr_code
            },
            slot_details: {
                date: slot.date,
                time_range: slot.time_range,
                start_time: slot.start_time,
                end_time: slot.end_time,
                ghat_name: ghat.name,
                ghat_name_hindi: ghat.name_hindi,
                is_shahi_snan: slot.is_shahi_snan
            }
        }
    });
});

// @desc    Get my bookings
// @route   GET /api/bookings/my
// @access  Private
const getMyBookings = asyncHandler(async (req, res) => {
    const { status } = req.query;

    let query = supabase
        .from('bookings')
        .select(`
            *,
            slot:bathing_slots(date, time_range, start_time, end_time, is_shahi_snan),
            ghat:ghats(name, name_hindi, ghat_type, has_changing_rooms, has_lockers)
        `)
        .eq('user_id', req.user.id)
        .order('created_at', { ascending: false });

    if (status) query = query.eq('status', status);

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

// @desc    Get booking by ID
// @route   GET /api/bookings/:id
// @access  Private
const getBookingById = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data, error } = await supabase
        .from('bookings')
        .select(`
            *,
            slot:bathing_slots(date, time_range, start_time, end_time, is_shahi_snan, capacity, booked_count),
            ghat:ghats(name, name_hindi, ghat_type, sector_id, has_changing_rooms, has_lockers, has_lifeguards, water_level, latitude, longitude),
            user:users(name, phone, priority_category)
        `)
        .eq('id', id)
        .single();

    if (error) {
        return res.status(404).json({
            success: false,
            error: { message: 'Booking not found' }
        });
    }

    const staffRoles = ['admin', 'police', 'medical', 'volunteer'];
    if (data.user_id !== req.user.id && !staffRoles.includes(req.user.role)) {
        return res.status(403).json({
            success: false,
            error: { message: 'Access denied' }
        });
    }

    res.json({
        success: true,
        data
    });
});

// @desc    Cancel booking
// @route   PUT /api/bookings/:id/cancel
// @access  Private
const cancelBooking = asyncHandler(async (req, res) => {
    const { id } = req.params;
    const { cancellation_reason } = req.body;

    const { data: booking, error: fetchError } = await supabase
        .from('bookings')
        .select('*, slot:bathing_slots(*)')
        .eq('id', id)
        .single();

    if (fetchError || !booking) {
        return res.status(404).json({
            success: false,
            error: { message: 'Booking not found' }
        });
    }

    if (booking.user_id !== req.user.id && req.user.role !== 'admin') {
        return res.status(403).json({
            success: false,
            error: { message: 'Access denied' }
        });
    }

    if (booking.status === 'cancelled') {
        return res.status(400).json({
            success: false,
            error: { message: 'Booking already cancelled' }
        });
    }

    if (booking.status === 'checked_in' || booking.status === 'completed') {
        return res.status(400).json({
            success: false,
            error: { message: `Cannot cancel booking with status: ${booking.status}` }
        });
    }

    const { data: updatedBooking, error: updateError } = await supabase
        .from('bookings')
        .update({
            status: 'cancelled',
            cancellation_reason,
            cancelled_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

    if (updateError) {
        return res.status(400).json({
            success: false,
            error: { message: 'Failed to cancel booking' }
        });
    }

    const slot = booking.slot;
    const updateSlotData = {
        booked_count: Math.max(0, (slot.booked_count || 0) - booking.number_of_people),
        is_full: false,
        updated_at: new Date().toISOString()
    };

    await supabase
        .from('bathing_slots')
        .update(updateSlotData)
        .eq('id', booking.slot_id);

    res.json({
        success: true,
        message: 'Booking cancelled successfully',
        data: updatedBooking
    });
});

// @desc    Check-in booking
// @route   PUT /api/bookings/:id/checkin
// @access  Private/Staff
const checkInBooking = asyncHandler(async (req, res) => {
    const { id } = req.params;

    const { data: booking, error: fetchError } = await supabase
        .from('bookings')
        .select('*')
        .eq('id', id)
        .single();

    if (fetchError || !booking) {
        return res.status(404).json({
            success: false,
            error: { message: 'Booking not found' }
        });
    }

    if (booking.status !== 'active') {
        return res.status(400).json({
            success: false,
            error: { message: `Cannot check-in. Booking status is: ${booking.status}` }
        });
    }

    const { data: updatedBooking, error: updateError } = await supabase
        .from('bookings')
        .update({
            status: 'checked_in',
            checked_in_at: new Date().toISOString(),
            checked_in_by: req.user.id,
            updated_at: new Date().toISOString()
        })
        .eq('id', id)
        .select()
        .single();

    if (updateError) {
        return res.status(400).json({
            success: false,
            error: { message: 'Failed to check-in' }
        });
    }

    res.json({
        success: true,
        message: '✅ Check-in successful! Jai Ganga Maiya! 🙏',
        data: updatedBooking
    });
});

// @desc    Verify booking by code
// @route   GET /api/bookings/verify/:code
// @access  Private/Staff
const verifyBookingByCode = asyncHandler(async (req, res) => {
    const { code } = req.params;

    const { data: booking, error } = await supabase
        .from('bookings')
        .select(`
            *,
            slot:bathing_slots(date, time_range, start_time, end_time, is_shahi_snan),
            ghat:ghats(name, name_hindi),
            user:users(name, phone, priority_category, photo_url)
        `)
        .eq('booking_code', code)
        .single();

    if (error || !booking) {
        return res.status(404).json({
            success: false,
            error: { message: 'Invalid booking code' }
        });
    }

    const bookingDate = new Date(booking.slot.date);
    const today = new Date();
    const isToday = bookingDate.toDateString() === today.toDateString();

    res.json({
        success: true,
        data: {
            ...booking,
            is_valid: booking.status === 'active',
            can_checkin: booking.status === 'active' && isToday,
            is_today: isToday
        }
    });
});

// @desc    Get all bookings
// @route   GET /api/bookings
// @access  Private/Admin
const getAllBookings = asyncHandler(async (req, res) => {
    const { status, date, ghat_id, limit = 50, offset = 0 } = req.query;

    let query = supabase
        .from('bookings')
        .select(`
            *,
            slot:bathing_slots(date, time_range),
            ghat:ghats(name),
            user:users(name, phone)
        `, { count: 'exact' })
        .order('created_at', { ascending: false })
        .range(parseInt(offset), parseInt(offset) + parseInt(limit) - 1);

    if (status) query = query.eq('status', status);
    if (ghat_id) query = query.eq('ghat_id', ghat_id);

    const { data, error, count } = await query;

    if (error) {
        return res.status(400).json({
            success: false,
            error: { message: error.message }
        });
    }

    res.json({
        success: true,
        count: data.length,
        total: count,
        data
    });
});

module.exports = {
    createBooking,
    getMyBookings,
    getBookingById,
    cancelBooking,
    checkInBooking,
    verifyBookingByCode,
    getAllBookings
};