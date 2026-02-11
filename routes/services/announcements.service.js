// =====================================================
// 🕉️ SANGAM SURAKSHA - ANNOUNCEMENTS SERVICE
// =====================================================

const { supabase } = require('../config/db');
const { v4: uuidv4 } = require('uuid');

class AnnouncementsService {
  // Get all announcements
  async getAll(filters = {}) {
    let query = supabase
      .from('announcements')
      .select('*')
      .order('created_at', { ascending: false });

    if (filters.type) {
      query = query.eq('type', filters.type);
    }

    if (filters.is_active !== undefined) {
      query = query.eq('is_active', filters.is_active);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data;
  }

  // Get active announcements
  async getActive() {
    const now = new Date().toISOString();
    
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('is_active', true)
      .or(`start_time.is.null,start_time.lte.${now}`)
      .or(`end_time.is.null,end_time.gte.${now}`)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  }

  // Get announcement by ID
  async getById(id) {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('id', id)
      .single();

    if (error) throw error;
    return data;
  }

  // Create announcement
  async create(announcementData) {
    const { data, error } = await supabase
      .from('announcements')
      .insert([{
        id: uuidv4(),
        title: announcementData.title,
        message: announcementData.message,
        type: announcementData.type || 'general',
        start_time: announcementData.start_time,
        end_time: announcementData.end_time,
        is_active: announcementData.is_active !== false,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // Update announcement
  async update(id, updateData) {
    const { data, error } = await supabase
      .from('announcements')
      .update({
        ...updateData,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // Delete announcement
  async delete(id) {
    const { error } = await supabase
      .from('announcements')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { deleted: true };
  }

  // Deactivate announcement
  async deactivate(id) {
    return this.update(id, { is_active: false });
  }

  // Get emergency announcements
  async getEmergency() {
    const { data, error } = await supabase
      .from('announcements')
      .select('*')
      .eq('type', 'emergency')
      .eq('is_active', true)
      .order('created_at', { ascending: false });

    if (error) throw error;
    return data;
  }

  // Broadcast emergency announcement
  async broadcastEmergency(announcementData) {
    const announcement = await this.create({
      ...announcementData,
      type: 'emergency',
      is_active: true
    });

    // Here you could add push notification logic
    // await pushNotificationService.sendToAll(announcement);

    return announcement;
  }
}

module.exports = new AnnouncementsService();