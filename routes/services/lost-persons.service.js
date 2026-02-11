// =====================================================
// 🕉️ SANGAM SURAKSHA - LOST PERSONS SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');
const notificationsService = require('./notifications.service');

class LostPersonsService {
  
  // Report a lost person
  async reportLostPerson(data) {
    const { 
      name, 
      age, 
      gender, 
      last_seen_sector_id, 
      last_seen_ghat_id, 
      description, 
      reported_by,
      photo_url 
    } = data;
    
    const { data: lostPerson, error } = await supabase
      .from('lost_persons')
      .insert({
        id: uuidv4(),
        name,
        age,
        gender,
        last_seen_sector_id,
        last_seen_ghat_id,
        description,
        reported_by,
        photo_url,
        status: 'missing'
      })
      .select(`
        *,
        sector:sectors(name, name_hindi),
        ghat:ghats(name, name_hindi),
        reporter:users(name, phone)
      `)
      .single();
    
    if (error) throw error;
    
    // Notify volunteers and police
    await this.notifyAuthorities(lostPerson);
    
    return lostPerson;
  }
  
  // Get all lost persons
  async getAllLostPersons(filters = {}) {
    let query = supabase
      .from('lost_persons')
      .select(`
        *,
        sector:sectors(name, name_hindi),
        ghat:ghats(name, name_hindi),
        reporter:users(name, phone)
      `);
    
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.sector_id) {
      query = query.eq('last_seen_sector_id', filters.sector_id);
    }
    if (filters.ghat_id) {
      query = query.eq('last_seen_ghat_id', filters.ghat_id);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Get lost person by ID
  async getLostPersonById(id) {
    const { data, error } = await supabase
      .from('lost_persons')
      .select(`
        *,
        sector:sectors(name, name_hindi, sector_number),
        ghat:ghats(name, name_hindi),
        reporter:users(name, phone)
      `)
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Update lost person
  async updateLostPerson(id, data) {
    const { data: lostPerson, error } = await supabase
      .from('lost_persons')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return lostPerson;
  }
  
  // Mark as found
  async markAsFound(id, foundLocation = null) {
    const { data: lostPerson, error } = await supabase
      .from('lost_persons')
      .update({
        status: 'found',
        description: (await this.getLostPersonById(id)).description + 
          `\n\n[FOUND] ${foundLocation ? 'Location: ' + foundLocation : 'Found successfully'}`,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select(`
        *,
        reporter:users(id, name, phone)
      `)
      .single();
    
    if (error) throw error;
    
    // Notify reporter
    if (lostPerson.reporter) {
      await notificationsService.createNotification({
        user_id: lostPerson.reported_by,
        title: '✅ व्यक्ति मिल गया!',
        message: `${lostPerson.name} मिल गए हैं। कृपया निकटतम सहायता केंद्र पर संपर्क करें।`,
        type: 'info'
      });
    }
    
    return lostPerson;
  }
  
  // Mark as reunited
  async markAsReunited(id) {
    const { data: lostPerson, error } = await supabase
      .from('lost_persons')
      .update({
        status: 'reunited',
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return lostPerson;
  }
  
  // Search lost persons
  async searchLostPersons(query) {
    const { data, error } = await supabase
      .from('lost_persons')
      .select(`
        *,
        sector:sectors(name),
        ghat:ghats(name)
      `)
      .eq('status', 'missing')
      .or(`name.ilike.%${query}%,description.ilike.%${query}%`);
    
    if (error) throw error;
    return data;
  }
  
  // Get missing persons count
  async getMissingCount() {
    const { count, error } = await supabase
      .from('lost_persons')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'missing');
    
    if (error) throw error;
    return { missing_count: count };
  }
  
  // Get lost persons statistics
  async getStats() {
    const { data: lostPersons } = await supabase
      .from('lost_persons')
      .select('status, gender, age');
    
    const byStatus = { missing: 0, found: 0, reunited: 0 };
    const byGender = { male: 0, female: 0, other: 0 };
    const byAgeGroup = { child: 0, adult: 0, elderly: 0 };
    
    lostPersons?.forEach(p => {
      byStatus[p.status]++;
      if (p.gender) byGender[p.gender]++;
      if (p.age) {
        if (p.age < 18) byAgeGroup.child++;
        else if (p.age >= 60) byAgeGroup.elderly++;
        else byAgeGroup.adult++;
      }
    });
    
    return {
      total: lostPersons?.length || 0,
      by_status: byStatus,
      by_gender: byGender,
      by_age_group: byAgeGroup,
      reunion_rate: lostPersons?.length > 0 
        ? Math.round(((byStatus.found + byStatus.reunited) / lostPersons.length) * 100)
        : 0
    };
  }
  
  // Notify authorities about lost person
  async notifyAuthorities(lostPerson) {
    const sectorName = lostPerson.sector?.name_hindi || lostPerson.sector?.name || 'Unknown';
    
    try {
      // Notify police
      await notificationsService.sendBulkNotifications({
        role: 'police',
        title: '🔍 लापता व्यक्ति की सूचना',
        message: `नाम: ${lostPerson.name}, आयु: ${lostPerson.age || 'N/A'}, अंतिम स्थान: ${sectorName}`,
        type: 'alert'
      });
      
      // Notify volunteers
      await notificationsService.sendBulkNotifications({
        role: 'volunteer',
        title: '🔍 लापता व्यक्ति की सूचना',
        message: `नाम: ${lostPerson.name}, आयु: ${lostPerson.age || 'N/A'}, अंतिम स्थान: ${sectorName}`,
        type: 'warning'
      });
    } catch (error) {
      console.error('Failed to notify authorities:', error);
    }
  }
}

module.exports = new LostPersonsService();