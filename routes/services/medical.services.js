// =====================================================
// 🕉️ SANGAM SURAKSHA - MEDICAL RESOURCES SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

class MedicalService {
  
  // Get all medical resources
  async getAllResources(filters = {}) {
    let query = supabase
      .from('medical_resources')
      .select('*');
    
    if (filters.type) {
      query = query.eq('type', filters.type);
    }
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    
    const { data, error } = await query.order('name');
    
    if (error) throw error;
    return data;
  }
  
  // Get resource by ID
  async getResourceById(id) {
    const { data, error } = await supabase
      .from('medical_resources')
      .select(`
        *,
        assigned_sos:sos_alerts(*)
      `)
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Create new resource
  async createResource(data) {
    const { name, type, contact_number, team_lead_name } = data;
    
    const { data: resource, error } = await supabase
      .from('medical_resources')
      .insert({
        id: uuidv4(),
        name,
        type,
        contact_number,
        team_lead_name,
        status: 'available'
      })
      .select()
      .single();
    
    if (error) throw error;
    return resource;
  }
  
  // Update resource
  async updateResource(id, data) {
    const { data: resource, error } = await supabase
      .from('medical_resources')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return resource;
  }
  
  // Delete resource
  async deleteResource(id) {
    const { error } = await supabase
      .from('medical_resources')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    return { deleted: true };
  }
  
  // Get available resources
  async getAvailableResources(type = null) {
    let query = supabase
      .from('medical_resources')
      .select('*')
      .eq('status', 'available');
    
    if (type) {
      query = query.eq('type', type);
    }
    
    const { data, error } = await query;
    
    if (error) throw error;
    return data;
  }
  
  // Dispatch resource to SOS
  async dispatchResource(resourceId, sosId, notes = null) {
    // Start transaction - update both resource and SOS
    
    // Update resource status
    const { data: resource, error: resourceError } = await supabase
      .from('medical_resources')
      .update({
        status: 'busy',
        assigned_sos_id: sosId,
        updated_at: new Date().toISOString()
      })
      .eq('id', resourceId)
      .eq('status', 'available') // Only if available
      .select()
      .single();
    
    if (resourceError) throw new Error('Resource not available or not found');
    
    // Update SOS alert
    const { data: sos, error: sosError } = await supabase
      .from('sos_alerts')
      .update({
        status: 'responding',
        assigned_medical_resource_id: resourceId,
        response_started_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', sosId)
      .select()
      .single();
    
    if (sosError) throw sosError;
    
    return {
      resource,
      sos,
      dispatch_time: new Date().toISOString(),
      notes
    };
  }
  
  // Release resource (after emergency resolved)
  async releaseResource(resourceId) {
    const { data: resource, error } = await supabase
      .from('medical_resources')
      .update({
        status: 'available',
        assigned_sos_id: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', resourceId)
      .select()
      .single();
    
    if (error) throw error;
    return resource;
  }
  
  // Set resource to maintenance
  async setMaintenance(resourceId, reason = null) {
    const { data: resource, error } = await supabase
      .from('medical_resources')
      .update({
        status: 'maintenance',
        assigned_sos_id: null,
        updated_at: new Date().toISOString()
      })
      .eq('id', resourceId)
      .select()
      .single();
    
    if (error) throw error;
    return { resource, maintenance_reason: reason };
  }
  
  // Get resource statistics
  async getResourceStats() {
    const { data: resources } = await supabase
      .from('medical_resources')
      .select('type, status');
    
    const byType = {};
    const byStatus = { available: 0, busy: 0, maintenance: 0, offline: 0 };
    
    resources?.forEach(r => {
      // By type
      if (!byType[r.type]) {
        byType[r.type] = { total: 0, available: 0, busy: 0, maintenance: 0, offline: 0 };
      }
      byType[r.type].total++;
      byType[r.type][r.status]++;
      
      // Overall by status
      byStatus[r.status]++;
    });
    
    return {
      total_resources: resources?.length || 0,
      by_status: byStatus,
      by_type: byType
    };
  }
  
  // Find nearest available resource (simplified - based on ghat assignment)
  async findNearestResource(ghatId, type = null) {
    // In a real implementation, this would use geolocation
    // For now, we'll just return available resources
    let query = supabase
      .from('medical_resources')
      .select('*')
      .eq('status', 'available');
    
    if (type) {
      query = query.eq('type', type);
    }
    
    const { data, error } = await query.limit(5);
    
    if (error) throw error;
    
    return {
      nearest: data?.[0] || null,
      alternatives: data?.slice(1) || []
    };
  }
}

module.exports = new MedicalService();