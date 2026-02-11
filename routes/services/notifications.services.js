// =====================================================
// 🕉️ SANGAM SURAKSHA - NOTIFICATIONS SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

class NotificationsService {
  
  // Create a single notification
  async createNotification(data) {
    const { user_id, title, message, type = 'info' } = data;
    
    const { data: notification, error } = await supabase
      .from('notifications')
      .insert({
        id: uuidv4(),
        user_id,
        title,
        message,
        type,
        is_read: false,
        sent_at: new Date().toISOString()
      })
      .select()
      .single();
    
    if (error) throw error;
    return notification;
  }
  
  // Send bulk notifications
  async sendBulkNotifications(data) {
    const { user_ids, role, sector_id, ghat_id, title, message, type = 'info' } = data;
    
    let targetUsers = [];
    
    // If specific user_ids provided
    if (user_ids && user_ids.length > 0) {
      targetUsers = user_ids;
    } else {
      // Build query based on filters
      let query = supabase.from('users').select('id');
      
      if (role) {
        query = query.eq('role', role);
      }
      if (sector_id) {
        query = query.eq('last_known_sector_id', sector_id);
      }
      if (ghat_id) {
        query = query.eq('last_known_ghat_id', ghat_id);
      }
      
      const { data: users, error } = await query;
      if (error) throw error;
      
      targetUsers = users.map(u => u.id);
    }
    
    if (targetUsers.length === 0) {
      return { sent_count: 0, notifications: [] };
    }
    
    // Create notifications for all users
    const notifications = targetUsers.map(user_id => ({
      id: uuidv4(),
      user_id,
      title,
      message,
      type,
      is_read: false,
      sent_at: new Date().toISOString()
    }));
    
    const { data: created, error } = await supabase
      .from('notifications')
      .insert(notifications)
      .select();
    
    if (error) throw error;
    
    return {
      sent_count: created.length,
      notifications: created
    };
  }
  
  // Send crowd congestion alert
  async sendCrowdCongestionAlert(sectorId, crowdLevel) {
    const { data: sector } = await supabase
      .from('sectors')
      .select('name, name_hindi')
      .eq('id', sectorId)
      .single();
    
    const title = crowdLevel === 'CRITICAL' 
      ? '🚨 गंभीर भीड़ चेतावनी!' 
      : '⚠️ भीड़ चेतावनी';
    
    const message = `${sector?.name_hindi || sector?.name} में ${
      crowdLevel === 'CRITICAL' ? 'अत्यधिक' : 'उच्च'
    } भीड़ है। कृपया वैकल्पिक मार्ग अपनाएं।`;
    
    return this.sendBulkNotifications({
      sector_id: sectorId,
      title,
      message,
      type: 'alert'
    });
  }
  
  // Send entry time reminder
  async sendEntryTimeReminder(bookingId) {
    const { data: booking, error } = await supabase
      .from('bookings')
      .select(`
        *,
        user:users(id, name),
        slot:bathing_slots(date, start_time, end_time),
        ghat:ghats(name, name_hindi)
      `)
      .eq('id', bookingId)
      .single();
    
    if (error) throw error;
    
    const title = '⏰ स्नान समय अनुस्मारक';
    const message = `आपका ${booking.ghat?.name_hindi || booking.ghat?.name} पर स्नान का समय ${booking.slot?.start_time} से ${booking.slot?.end_time} तक है। कृपया समय पर पहुंचें।`;
    
    return this.createNotification({
      user_id: booking.user_id,
      title,
      message,
      type: 'reminder'
    });
  }
  
  // Send delay notification
  async sendDelayNotification(bookingId, delayMinutes, reason) {
    const { data: booking } = await supabase
      .from('bookings')
      .select('user_id, ghat:ghats(name, name_hindi)')
      .eq('id', bookingId)
      .single();
    
    const title = '⏳ विलंब सूचना';
    const message = `${booking.ghat?.name_hindi || booking.ghat?.name} पर ${delayMinutes} मिनट की देरी है। कारण: ${reason}`;
    
    return this.createNotification({
      user_id: booking.user_id,
      title,
      message,
      type: 'warning'
    });
  }
  
  // Get user notifications
  async getUserNotifications(userId, page = 1, limit = 20) {
    const offset = (page - 1) * limit;
    
    const { data, error, count } = await supabase
      .from('notifications')
      .select('*', { count: 'exact' })
      .eq('user_id', userId)
      .order('sent_at', { ascending: false })
      .range(offset, offset + limit - 1);
    
    if (error) throw error;
    
    return {
      notifications: data,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
        hasNext: offset + limit < count,
        hasPrev: page > 1
      }
    };
  }
  
  // Mark notification as read
  async markAsRead(notificationId, userId) {
    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true, updated_at: new Date().toISOString() })
      .eq('id', notificationId)
      .eq('user_id', userId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Mark all notifications as read
  async markAllAsRead(userId) {
    const { data, error } = await supabase
      .from('notifications')
      .update({ is_read: true, updated_at: new Date().toISOString() })
      .eq('user_id', userId)
      .eq('is_read', false)
      .select();
    
    if (error) throw error;
    return { updated_count: data.length };
  }
  
  // Get unread count
  async getUnreadCount(userId) {
    const { count, error } = await supabase
      .from('notifications')
      .select('*', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('is_read', false);
    
    if (error) throw error;
    return { unread_count: count };
  }
  
  // Delete notification
  async deleteNotification(notificationId, userId) {
    const { error } = await supabase
      .from('notifications')
      .delete()
      .eq('id', notificationId)
      .eq('user_id', userId);
    
    if (error) throw error;
    return { deleted: true };
  }
}

module.exports = new NotificationsService();