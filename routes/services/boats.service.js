// =====================================================
// 🕉️ SANGAM SURAKSHA - BOATS SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

class BoatsService {
  
  // Get all boats
  async getAllBoats(filters = {}) {
    let query = supabase
      .from('boats')
      .select(`
        *,
        assigned_ghat:ghats(name, name_hindi)
      `);
    
    if (filters.type) {
      query = query.eq('type', filters.type);
    }
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.ghat_id) {
      query = query.eq('assigned_ghat_id', filters.ghat_id);
    }
    
    const { data, error } = await query.order('name');
    
    if (error) throw error;
    return data;
  }
  
  // Get boat by ID
  async getBoatById(id) {
    const { data, error } = await supabase
      .from('boats')
      .select(`
        *,
        assigned_ghat:ghats(name, name_hindi)
      `)
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Create boat
  async createBoat(data) {
    const { name, type = 'rescue', capacity, assigned_ghat_id } = data;
    
    const { data: boat, error } = await supabase
      .from('boats')
      .insert({
        id: uuidv4(),
        name,
        type,
        capacity,
        assigned_ghat_id,
        status: 'available'
      })
      .select()
      .single();
    
    if (error) throw error;
    return boat;
  }
  
  // Update boat
  async updateBoat(id, data) {
    const { data: boat, error } = await supabase
      .from('boats')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return boat;
  }
  
  // Delete boat
  async deleteBoat(id) {
    const { error } = await supabase
      .from('boats')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    return { deleted: true };
  }
  
  // Get available boats
  async getAvailableBoats(type = null) {
    let query = supabase
      .from('boats')
      .select(`
        *,
        assigned_ghat:ghats(name, name_hindi)
      `)
      .eq('status', 'available');
    
    if (type) {
      query = query.eq('type', type);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return data;
  }
  
  // Book a boat
  async bookBoat(data) {
    const { boat_id, user_id, number_of_people = 1, booking_time } = data;
    
    // Check boat availability
    const { data: boat, error: boatError } = await supabase
      .from('boats')
      .select('*')
      .eq('id', boat_id)
      .eq('status', 'available')
      .single();
    
    if (boatError || !boat) {
      throw new Error('Boat not available');
    }
    
    // Check capacity
    if (number_of_people > boat.capacity) {
      throw new Error(`Boat capacity is ${boat.capacity} people`);
    }
    
    // Create booking
    const { data: booking, error } = await supabase
      .from('boat_bookings')
      .insert({
        id: uuidv4(),
        boat_id,
        user_id,
        number_of_people,
        booking_time: booking_time || new Date().toISOString(),
        status: 'active'
      })
      .select(`
        *,
        boat:boats(name, type),
        user:users(name, phone)
      `)
      .single();
    
    if (error) throw error;
    
    // Update boat status
    await supabase
      .from('boats')
      .update({ status: 'busy' })
      .eq('id', boat_id);
    
    return booking;
  }
  
  // Get user's boat bookings
  async getUserBookings(userId) {
    const { data, error } = await supabase
      .from('boat_bookings')
      .select(`
        *,
        boat:boats(name, type, assigned_ghat:ghats(name))
      `)
      .eq('user_id', userId)
      .order('booking_time', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Complete boat booking
  async completeBooking(bookingId) {
    const { data: booking, error: bookingError } = await supabase
      .from('boat_bookings')
      .select('boat_id')
      .eq('id', bookingId)
      .single();
    
    if (bookingError) throw bookingError;
    
    // Update booking status
    const { data: updated, error } = await supabase
      .from('boat_bookings')
      .update({
        status: 'completed',
        updated_at: new Date().toISOString()
      })
      .eq('id', bookingId)
      .select()
      .single();
    
    if (error) throw error;
    
    // Release boat
    await supabase
      .from('boats')
      .update({ status: 'available' })
      .eq('id', booking.boat_id);
    
    return updated;
  }
  
  // Cancel boat booking
  async cancelBooking(bookingId) {
    const { data: booking, error: bookingError } = await supabase
      .from('boat_bookings')
      .select('boat_id')
      .eq('id', bookingId)
      .single();
    
    if (bookingError) throw bookingError;
    
    const { data: updated, error } = await supabase
      .from('boat_bookings')
      .update({
        status: 'cancelled',
        updated_at: new Date().toISOString()
      })
      .eq('id', bookingId)
      .select()
      .single();
    
    if (error) throw error;
    
    // Release boat
    await supabase
      .from('boats')
      .update({ status: 'available' })
      .eq('id', booking.boat_id);
    
    return updated;
  }
  
  // Get boat statistics
  async getBoatStats() {
    const { data: boats } = await supabase
      .from('boats')
      .select('type, status');
    
    const { data: bookings } = await supabase
      .from('boat_bookings')
      .select('status')
      .gte('booking_time', new Date().toISOString().split('T')[0]);
    
    const byType = {};
    const byStatus = { available: 0, busy: 0, maintenance: 0, offline: 0 };
    
    boats?.forEach(b => {
      if (!byType[b.type]) {
        byType[b.type] = { total: 0, available: 0 };
      }
      byType[b.type].total++;
      if (b.status === 'available') byType[b.type].available++;
      byStatus[b.status]++;
    });
    
    return {
      total_boats: boats?.length || 0,
      by_type: byType,
      by_status: byStatus,
      today_bookings: bookings?.length || 0,
      active_bookings: bookings?.filter(b => b.status === 'active').length || 0
    };
  }
}

module.exports = new BoatsService();