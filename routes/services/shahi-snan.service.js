// =====================================================
// 🕉️ SANGAM SURAKSHA - SHAHI SNAN SERVICE
// =====================================================

const { supabase } = require('../config/db');
const { v4: uuidv4 } = require('uuid');

class ShahiSnanService {
  // Get all Shahi Snan dates
  async getAllDates() {
    const { data, error } = await supabase
      .from('shahi_snan_dates')
      .select(`
        *,
        ghat:ghats(id, name, name_hindi)
      `)
      .order('date', { ascending: true });

    if (error) throw error;
    return data;
  }

  // Get upcoming Shahi Snan dates
  async getUpcomingDates() {
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
      .from('shahi_snan_dates')
      .select(`
        *,
        ghat:ghats(id, name, name_hindi, sector_id)
      `)
      .gte('date', today)
      .order('date', { ascending: true });

    if (error) throw error;
    return data;
  }

  // Get Shahi Snan by ID
  async getById(id) {
    const { data, error } = await supabase
      .from('shahi_snan_dates')
      .select(`
        *,
        ghat:ghats(id, name, name_hindi, sector_id, max_capacity)
      `)
      .eq('id', id)
      .single();

    if (error) throw error;
    return data;
  }

  // Create Shahi Snan date
  async create(shahiSnanData) {
    const { data, error } = await supabase
      .from('shahi_snan_dates')
      .insert([{
        id: uuidv4(),
        date: shahiSnanData.date,
        description: shahiSnanData.description,
        start_time: shahiSnanData.start_time,
        end_time: shahiSnanData.end_time,
        ghat_id: shahiSnanData.ghat_id,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      }])
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // Update Shahi Snan date
  async update(id, updateData) {
    const { data, error } = await supabase
      .from('shahi_snan_dates')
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

  // Delete Shahi Snan date
  async delete(id) {
    const { error } = await supabase
      .from('shahi_snan_dates')
      .delete()
      .eq('id', id);

    if (error) throw error;
    return { deleted: true };
  }

  // Get next Shahi Snan
  async getNextShahiSnan() {
    const today = new Date().toISOString().split('T')[0];
    
    const { data, error } = await supabase
      .from('shahi_snan_dates')
      .select(`
        *,
        ghat:ghats(id, name, name_hindi)
      `)
      .gte('date', today)
      .order('date', { ascending: true })
      .limit(1)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return data;
  }

  // Check if date is Shahi Snan
  async isShahiSnanDate(date) {
    const { data, error } = await supabase
      .from('shahi_snan_dates')
      .select('id, description')
      .eq('date', date)
      .single();

    if (error && error.code !== 'PGRST116') throw error;
    return { isShahiSnan: !!data, details: data };
  }
}

module.exports = new ShahiSnanService();