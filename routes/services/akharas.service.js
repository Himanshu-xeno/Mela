// =====================================================
// 🕉️ SANGAM SURAKSHA - AKHARAS SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

class AkharasService {
  
  // Get all akharas
  async getAllAkharas(filters = {}) {
    let query = supabase
      .from('akharas')
      .select(`
        *,
        sector:sectors(name, name_hindi, sector_number),
        ghat:ghats(name, name_hindi),
        leader:users(name, phone)
      `);
    
    if (filters.type) {
      query = query.eq('type', filters.type);
    }
    if (filters.sector_id) {
      query = query.eq('sector_id', filters.sector_id);
    }
    
    const { data, error } = await query.order('name');
    
    if (error) throw error;
    return data;
  }
  
  // Get akhara by ID
  async getAkharaById(id) {
    const { data, error } = await supabase
      .from('akharas')
      .select(`
        *,
        sector:sectors(name, name_hindi, sector_number, latitude, longitude),
        ghat:ghats(name, name_hindi),
        leader:users(name, phone, email)
      `)
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Create akhara
  async createAkhara(data) {
    const { 
      name, 
      description, 
      sector_id, 
      ghat_id, 
      leader_id, 
      contact_number,
      type = 'general'
    } = data;
    
    const { data: akhara, error } = await supabase
      .from('akharas')
      .insert({
        id: uuidv4(),
        name,
        description,
        sector_id,
        ghat_id,
        leader_id,
        contact_number,
        type
      })
      .select()
      .single();
    
    if (error) throw error;
    return akhara;
  }
  
  // Update akhara
  async updateAkhara(id, data) {
    const { data: akhara, error } = await supabase
      .from('akharas')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return akhara;
  }
  
  // Delete akhara
  async deleteAkhara(id) {
    const { error } = await supabase
      .from('akharas')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    return { deleted: true };
  }
  
  // Search akharas
  async searchAkharas(query) {
    const { data, error } = await supabase
      .from('akharas')
      .select(`
        *,
        sector:sectors(name),
        ghat:ghats(name)
      `)
      .or(`name.ilike.%${query}%,description.ilike.%${query}%,type.ilike.%${query}%`);
    
    if (error) throw error;
    return data;
  }
  
  // Get akharas by sector
  async getAkharasBySector(sectorId) {
    const { data, error } = await supabase
      .from('akharas')
      .select(`
        *,
        ghat:ghats(name, name_hindi),
        leader:users(name, phone)
      `)
      .eq('sector_id', sectorId);
    
    if (error) throw error;
    return data;
  }
  
  // Get akhara types
  async getAkharaTypes() {
    const { data, error } = await supabase
      .from('akharas')
      .select('type');
    
    if (error) throw error;
    
    const types = [...new Set(data.map(a => a.type))];
    return types;
  }
  
  // Get akhara statistics
  async getStats() {
    const { data: akharas } = await supabase
      .from('akharas')
      .select('type, sector_id');
    
    const byType = {};
    akharas?.forEach(a => {
      byType[a.type] = (byType[a.type] || 0) + 1;
    });
    
    return {
      total: akharas?.length || 0,
      by_type: byType
    };
  }
}

module.exports = new AkharasService();