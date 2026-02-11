// =====================================================
// 🕉️ SANGAM SURAKSHA - INCIDENTS SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');
const notificationsService = require('./notifications.service');

class IncidentsService {
  
  // Get all incidents
  async getAllIncidents(filters = {}) {
    let query = supabase
      .from('incidents')
      .select(`
        *,
        sos:sos_alerts(*),
        reporter:users(name, phone, role)
      `);
    
    if (filters.status) {
      query = query.eq('status', filters.status);
    }
    if (filters.type) {
      query = query.eq('type', filters.type);
    }
    if (filters.severity) {
      query = query.eq('severity', filters.severity);
    }
    
    const { data, error } = await query.order('created_at', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Get incident by ID
  async getIncidentById(id) {
    const { data, error } = await supabase
      .from('incidents')
      .select(`
        *,
        sos:sos_alerts(
          *,
          user:users(name, phone),
          sector:sectors(name),
          ghat:ghats(name)
        ),
        reporter:users(name, phone, role)
      `)
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Create new incident
  async createIncident(data) {
    const { sos_id, type, description, severity = 'medium', reported_by } = data;
    
    const { data: incident, error } = await supabase
      .from('incidents')
      .insert({
        id: uuidv4(),
        sos_id,
        type,
        description,
        severity,
        reported_by,
        status: 'open'
      })
      .select(`
        *,
        sos:sos_alerts(*),
        reporter:users(name, phone)
      `)
      .single();
    
    if (error) throw error;
    
    // Notify admins about new incident
    await this.notifyAdmins(incident);
    
    return incident;
  }
  
  // Update incident
  async updateIncident(id, data) {
    const { data: incident, error } = await supabase
      .from('incidents')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return incident;
  }
  
  // Update incident status
  async updateStatus(id, status) {
    const { data: incident, error } = await supabase
      .from('incidents')
      .update({
        status,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return incident;
  }
  
  // Escalate incident
  async escalateIncident(id, newSeverity, escalationReason, escalatedTo = null) {
    const { data: currentIncident } = await supabase
      .from('incidents')
      .select('*')
      .eq('id', id)
      .single();
    
    if (!currentIncident) throw new Error('Incident not found');
    
    const { data: incident, error } = await supabase
      .from('incidents')
      .update({
        severity: newSeverity,
        status: 'in_progress',
        description: `${currentIncident.description || ''}\n\n[ESCALATED] Reason: ${escalationReason}`,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    
    // Notify about escalation
    await this.notifyEscalation(incident, escalationReason);
    
    return {
      incident,
      escalation: {
        previous_severity: currentIncident.severity,
        new_severity: newSeverity,
        reason: escalationReason,
        escalated_to: escalatedTo,
        escalated_at: new Date().toISOString()
      }
    };
  }
  
  // Resolve incident
  async resolveIncident(id, resolutionNotes) {
    const { data: incident, error } = await supabase
      .from('incidents')
      .update({
        status: 'resolved',
        description: (await this.getIncidentById(id)).description + `\n\n[RESOLVED] ${resolutionNotes}`,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return incident;
  }
  
  // Dismiss incident
  async dismissIncident(id, reason) {
    const { data: incident, error } = await supabase
      .from('incidents')
      .update({
        status: 'dismissed',
        description: (await this.getIncidentById(id)).description + `\n\n[DISMISSED] ${reason}`,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return incident;
  }
  
  // Get incidents by type
  async getIncidentsByType(type) {
    const { data, error } = await supabase
      .from('incidents')
      .select('*')
      .eq('type', type)
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Get open incidents
  async getOpenIncidents() {
    const { data, error } = await supabase
      .from('incidents')
      .select(`
        *,
        sos:sos_alerts(*),
        reporter:users(name, phone)
      `)
      .in('status', ['open', 'in_progress'])
      .order('severity', { ascending: false })
      .order('created_at', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Get incident statistics
  async getIncidentStats(startDate = null, endDate = null) {
    let query = supabase.from('incidents').select('*');
    
    if (startDate) {
      query = query.gte('created_at', startDate);
    }
    if (endDate) {
      query = query.lte('created_at', endDate);
    }
    
    const { data: incidents } = await query;
    
    const byStatus = { open: 0, in_progress: 0, resolved: 0, dismissed: 0 };
    const bySeverity = { low: 0, medium: 0, high: 0, critical: 0 };
    const byType = {};
    
    incidents?.forEach(i => {
      byStatus[i.status]++;
      bySeverity[i.severity]++;
      byType[i.type] = (byType[i.type] || 0) + 1;
    });
    
    return {
      total: incidents?.length || 0,
      by_status: byStatus,
      by_severity: bySeverity,
      by_type: byType,
      resolution_rate: incidents?.length > 0 
        ? Math.round((byStatus.resolved / incidents.length) * 100) 
        : 0
    };
  }
  
  // Notify admins about new incident
  async notifyAdmins(incident) {
    try {
      await notificationsService.sendBulkNotifications({
        role: 'admin',
        title: `🚨 New Incident: ${incident.type}`,
        message: `Severity: ${incident.severity.toUpperCase()}. ${incident.description || 'No description'}`,
        type: incident.severity === 'critical' ? 'alert' : 'warning'
      });
    } catch (error) {
      console.error('Failed to notify admins:', error);
    }
  }
  
  // Notify about escalation
  async notifyEscalation(incident, reason) {
    try {
      await notificationsService.sendBulkNotifications({
        role: 'admin',
        title: `⚠️ Incident Escalated: ${incident.type}`,
        message: `New severity: ${incident.severity.toUpperCase()}. Reason: ${reason}`,
        type: 'alert'
      });
    } catch (error) {
      console.error('Failed to notify escalation:', error);
    }
  }
}

module.exports = new IncidentsService();