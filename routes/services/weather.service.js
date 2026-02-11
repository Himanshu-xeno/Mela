// =====================================================
// 🕉️ SANGAM SURAKSHA - WEATHER ALERTS SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');
const notificationsService = require('./notifications.service');

class WeatherService {
  
  // Get all weather alerts
  async getAllAlerts(includeExpired = false) {
    let query = supabase
      .from('weather_alerts')
      .select('*');
    
    if (!includeExpired) {
      query = query.or(`expires_at.is.null,expires_at.gte.${new Date().toISOString()}`);
    }
    
    const { data, error } = await query.order('issued_at', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Get active alerts
  async getActiveAlerts() {
    const { data, error } = await supabase
      .from('weather_alerts')
      .select('*')
      .or(`expires_at.is.null,expires_at.gte.${new Date().toISOString()}`)
      .order('severity', { ascending: false });
    
    if (error) throw error;
    return data;
  }
  
  // Get alert by ID
  async getAlertById(id) {
    const { data, error } = await supabase
      .from('weather_alerts')
      .select('*')
      .eq('id', id)
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Create weather alert
  async createAlert(data) {
    const { 
      title, 
      message, 
      severity = 'moderate', 
      expires_at = null,
      affected_sectors = null
    } = data;
    
    const { data: alert, error } = await supabase
      .from('weather_alerts')
      .insert({
        id: uuidv4(),
        title,
        message,
        severity,
        issued_at: new Date().toISOString(),
        expires_at,
        affected_sectors
      })
      .select()
      .single();
    
    if (error) throw error;
    
    // Notify users about weather alert
    await this.notifyUsersAboutAlert(alert);
    
    return alert;
  }
  
  // Update weather alert
  async updateAlert(id, data) {
    const { data: alert, error } = await supabase
      .from('weather_alerts')
      .update({
        ...data,
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return alert;
  }
  
  // Delete/expire weather alert
  async expireAlert(id) {
    const { data: alert, error } = await supabase
      .from('weather_alerts')
      .update({
        expires_at: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', id)
      .select()
      .single();
    
    if (error) throw error;
    return alert;
  }
  
  // Delete weather alert
  async deleteAlert(id) {
    const { error } = await supabase
      .from('weather_alerts')
      .delete()
      .eq('id', id);
    
    if (error) throw error;
    return { deleted: true };
  }
  
  // Get alerts by severity
  async getAlertsBySeverity(severity) {
    const { data, error } = await supabase
      .from('weather_alerts')
      .select('*')
      .eq('severity', severity)
      .or(`expires_at.is.null,expires_at.gte.${new Date().toISOString()}`);
    
    if (error) throw error;
    return data;
  }
  
  // Notify users about weather alert
  async notifyUsersAboutAlert(alert) {
    const notificationType = alert.severity === 'critical' ? 'alert' : 'warning';
    const emoji = {
      'low': 'ℹ️',
      'moderate': '⚠️',
      'high': '🌧️',
      'critical': '🚨'
    };
    
    try {
      // If specific sectors affected
      if (alert.affected_sectors && alert.affected_sectors.length > 0) {
        for (const sectorId of alert.affected_sectors) {
          await notificationsService.sendBulkNotifications({
            sector_id: sectorId,
            title: `${emoji[alert.severity] || '⚠️'} ${alert.title}`,
            message: alert.message,
            type: notificationType
          });
        }
      } else {
        // Notify all pilgrims
        await notificationsService.sendBulkNotifications({
          role: 'pilgrim',
          title: `${emoji[alert.severity] || '⚠️'} ${alert.title}`,
          message: alert.message,
          type: notificationType
        });
      }
    } catch (error) {
      console.error('Failed to notify users about weather alert:', error);
    }
  }
  
  // Get current weather condition (mock - integrate with real API)
  async getCurrentWeather() {
    // This would integrate with a real weather API
    // For now, returning mock data
    return {
      temperature: '22°C',
      humidity: '65%',
      wind_speed: '12 km/h',
      condition: 'Partly Cloudy',
      last_updated: new Date().toISOString(),
      forecast: {
        today: 'Partly cloudy with chances of light rain in evening',
        tomorrow: 'Clear skies expected'
      }
    };
  }
}

module.exports = new WeatherService();
