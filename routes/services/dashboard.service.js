// =====================================================
// 🕉️ SANGAM SURAKSHA - DASHBOARD SERVICE
// =====================================================

const { supabase } = require('../config/supabase');

class DashboardService {
  
  // ==================== ADMIN DASHBOARD ====================
  
  async getAdminDashboard() {
    const [
      liveStats,
      footfallToday,
      sosStats,
      bookingStats,
      incidentStats
    ] = await Promise.all([
      this.getLiveStatistics(),
      this.getFootfallToday(),
      this.getSOSStatistics(),
      this.getBookingStatistics(),
      this.getIncidentStatistics()
    ]);
    
    return {
      live_statistics: liveStats,
      footfall_today: footfallToday,
      sos_statistics: sosStats,
      booking_statistics: bookingStats,
      incident_statistics: incidentStats,
      timestamp: new Date().toISOString()
    };
  }
  
  async getLiveStatistics() {
    const { data: sectors } = await supabase
      .from('sectors')
      .select('current_count, max_capacity, crowd_level, is_open');
    
    const { data: users } = await supabase
      .from('users')
      .select('role', { count: 'exact' });
    
    const { data: activeUsers } = await supabase
      .from('users')
      .select('id', { count: 'exact' })
      .eq('is_active', true)
      .gte('last_location_update', new Date(Date.now() - 3600000).toISOString()); // Active in last hour
    
    const totalPilgrims = sectors?.reduce((sum, s) => sum + s.current_count, 0) || 0;
    const totalCapacity = sectors?.reduce((sum, s) => sum + s.max_capacity, 0) || 0;
    
    return {
      total_pilgrims_present: totalPilgrims,
      total_capacity: totalCapacity,
      capacity_utilization: Math.round((totalPilgrims / totalCapacity) * 100),
      active_users: activeUsers?.length || 0,
      total_registered_users: users?.length || 0,
      open_sectors: sectors?.filter(s => s.is_open).length || 0,
      closed_sectors: sectors?.filter(s => !s.is_open).length || 0,
      critical_zones: sectors?.filter(s => s.crowd_level === 'CRITICAL').length || 0
    };
  }
  
  async getFootfallToday() {
    const today = new Date().toISOString().split('T')[0];
    
    const { data: bookings } = await supabase
      .from('bookings')
      .select('number_of_people, status, checked_in_at')
      .gte('created_at', `${today}T00:00:00`)
      .lte('created_at', `${today}T23:59:59`);
    
    const checkedIn = bookings?.filter(b => b.status === 'checked_in' || b.status === 'completed') || [];
    
    return {
      total_bookings: bookings?.length || 0,
      total_people_booked: bookings?.reduce((sum, b) => sum + b.number_of_people, 0) || 0,
      checked_in_count: checkedIn.length,
      checked_in_people: checkedIn.reduce((sum, b) => sum + b.number_of_people, 0),
      pending_checkin: bookings?.filter(b => b.status === 'active').length || 0
    };
  }
  
  async getSOSStatistics() {
    const { data: sosAlerts } = await supabase
      .from('sos_alerts')
      .select('status, priority, alert_type, response_time_seconds')
      .gte('created_at', new Date(Date.now() - 86400000).toISOString()); // Last 24 hours
    
    const resolved = sosAlerts?.filter(s => s.status === 'resolved') || [];
    const avgResponseTime = resolved.length > 0
      ? resolved.reduce((sum, s) => sum + (s.response_time_seconds || 0), 0) / resolved.length
      : 0;
    
    return {
      total_alerts_24h: sosAlerts?.length || 0,
      active_alerts: sosAlerts?.filter(s => !['resolved', 'false_alarm'].includes(s.status)).length || 0,
      resolved_alerts: resolved.length,
      by_type: this.groupBy(sosAlerts || [], 'alert_type'),
      by_priority: this.groupBy(sosAlerts || [], 'priority'),
      average_response_time_seconds: Math.round(avgResponseTime)
    };
  }
  
  async getBookingStatistics() {
    const today = new Date().toISOString().split('T')[0];
    
    const { data: todayBookings } = await supabase
      .from('bookings')
      .select('status, is_priority, ghat_id')
      .gte('created_at', `${today}T00:00:00`);
    
    return {
      today: {
        total: todayBookings?.length || 0,
        active: todayBookings?.filter(b => b.status === 'active').length || 0,
        checked_in: todayBookings?.filter(b => b.status === 'checked_in').length || 0,
        completed: todayBookings?.filter(b => b.status === 'completed').length || 0,
        cancelled: todayBookings?.filter(b => b.status === 'cancelled').length || 0,
        no_show: todayBookings?.filter(b => b.status === 'no_show').length || 0,
        priority: todayBookings?.filter(b => b.is_priority).length || 0
      }
    };
  }
  
  async getIncidentStatistics() {
    const { data: incidents } = await supabase
      .from('incidents')
      .select('status, severity, type')
      .gte('created_at', new Date(Date.now() - 86400000).toISOString());
    
    return {
      total_24h: incidents?.length || 0,
      open: incidents?.filter(i => i.status === 'open').length || 0,
      in_progress: incidents?.filter(i => i.status === 'in_progress').length || 0,
      resolved: incidents?.filter(i => i.status === 'resolved').length || 0,
      by_severity: this.groupBy(incidents || [], 'severity'),
      by_type: this.groupBy(incidents || [], 'type')
    };
  }
  
  // Get footfall analytics with date range
  async getFootfallAnalytics(startDate, endDate) {
    const { data: bookings, error } = await supabase
      .from('bookings')
      .select('created_at, number_of_people, status, checked_in_at, ghat_id')
      .gte('created_at', startDate)
      .lte('created_at', endDate);
    
    if (error) throw error;
    
    // Group by date
    const byDate = {};
    bookings?.forEach(b => {
      const date = b.created_at.split('T')[0];
      if (!byDate[date]) {
        byDate[date] = { bookings: 0, people: 0, checked_in: 0 };
      }
      byDate[date].bookings++;
      byDate[date].people += b.number_of_people;
      if (b.checked_in_at) byDate[date].checked_in++;
    });
    
    return {
      date_range: { start: startDate, end: endDate },
      total_bookings: bookings?.length || 0,
      total_people: bookings?.reduce((sum, b) => sum + b.number_of_people, 0) || 0,
      daily_breakdown: Object.entries(byDate).map(([date, data]) => ({
        date,
        ...data
      })).sort((a, b) => a.date.localeCompare(b.date))
    };
  }
  
  // ==================== POLICE DASHBOARD ====================
  
  async getPoliceDashboard() {
    const [
      crowdHeatmap,
      congestionZones,
      activeAlerts,
      recentIncidents,
      patrolInfo
    ] = await Promise.all([
      this.getCrowdHeatmap(),
      this.getCongestionZones(),
      this.getActiveSOSAlerts(),
      this.getRecentIncidents(),
      this.getPatrolInfo()
    ]);
    
    return {
      crowd_heatmap: crowdHeatmap,
      congestion_zones: congestionZones,
      active_sos_alerts: activeAlerts,
      recent_incidents: recentIncidents,
      patrol_info: patrolInfo,
      timestamp: new Date().toISOString()
    };
  }
  
  async getCrowdHeatmap() {
    const { data: sectors } = await supabase
      .from('sectors')
      .select('id, name, name_hindi, latitude, longitude, current_count, max_capacity, crowd_level')
      .not('latitude', 'is', null);
    
    return sectors?.map(s => ({
      sector_id: s.id,
      name: s.name_hindi || s.name,
      latitude: s.latitude,
      longitude: s.longitude,
      density: Math.round((s.current_count / s.max_capacity) * 100),
      crowd_level: s.crowd_level,
      color: this.getCrowdColor(s.crowd_level)
    })) || [];
  }
  
  async getCongestionZones() {
    const { data: sectors } = await supabase
      .from('sectors')
      .select('*')
      .in('crowd_level', ['HIGH', 'CRITICAL'])
      .order('crowd_level', { ascending: false });
    
    return sectors?.map(s => ({
      ...s,
      percentage: Math.round((s.current_count / s.max_capacity) * 100),
      recommendation: s.crowd_level === 'CRITICAL' 
        ? 'Deploy additional force immediately' 
        : 'Monitor closely, prepare backup'
    })) || [];
  }
  
  async getActiveSOSAlerts() {
    const { data: alerts } = await supabase
      .from('sos_alerts')
      .select(`
        *,
        user:users(name, phone),
        sector:sectors(name),
        ghat:ghats(name)
      `)
      .not('status', 'in', '("resolved","false_alarm")')
      .order('created_at', { ascending: false })
      .limit(20);
    
    return alerts || [];
  }
  
  async getRecentIncidents() {
    const { data: incidents } = await supabase
      .from('incidents')
      .select(`
        *,
        reporter:users(name, phone)
      `)
      .order('created_at', { ascending: false })
      .limit(10);
    
    return incidents || [];
  }
  
  async getPatrolInfo() {
    // Get police personnel on duty
    const { data: policeUsers } = await supabase
      .from('users')
      .select('id, name, last_known_sector_id, last_location_update')
      .eq('role', 'police')
      .eq('is_active', true);
    
    return {
      on_duty_count: policeUsers?.length || 0,
      personnel: policeUsers || []
    };
  }
  
  // ==================== MEDICAL DASHBOARD ====================
  
  async getMedicalDashboard() {
    const [
      resourceMapping,
      availability,
      activeEmergencies,
      recentMedicalSOS
    ] = await Promise.all([
      this.getMedicalResourceMapping(),
      this.getResourceAvailability(),
      this.getActiveEmergencies(),
      this.getRecentMedicalSOS()
    ]);
    
    return {
      resource_mapping: resourceMapping,
      availability_summary: availability,
      active_emergencies: activeEmergencies,
      recent_medical_sos: recentMedicalSOS,
      timestamp: new Date().toISOString()
    };
  }
  
  async getMedicalResourceMapping() {
    const { data: resources } = await supabase
      .from('medical_resources')
      .select('*')
      .order('type');
    
    return {
      all_resources: resources || [],
      by_type: this.groupBy(resources || [], 'type')
    };
  }
  
  async getResourceAvailability() {
    const { data: resources } = await supabase
      .from('medical_resources')
      .select('type, status');
    
    return {
      total: resources?.length || 0,
      available: resources?.filter(r => r.status === 'available').length || 0,
      busy: resources?.filter(r => r.status === 'busy').length || 0,
      maintenance: resources?.filter(r => r.status === 'maintenance').length || 0,
      by_type_status: this.groupByMultiple(resources || [], ['type', 'status'])
    };
  }
  
  async getActiveEmergencies() {
    const { data: emergencies } = await supabase
      .from('sos_alerts')
      .select(`
        *,
        user:users(name, phone, age, gender),
        sector:sectors(name),
        ghat:ghats(name),
        assigned_resource:medical_resources(name, type, contact_number)
      `)
      .in('alert_type', ['medical', 'drowning'])
      .not('status', 'in', '("resolved","false_alarm")')
      .order('priority', { ascending: false });
    
    return emergencies || [];
  }
  
  async getRecentMedicalSOS() {
    const { data: sos } = await supabase
      .from('sos_alerts')
      .select(`
        *,
        user:users(name, phone)
      `)
      .in('alert_type', ['medical', 'drowning'])
      .order('created_at', { ascending: false })
      .limit(20);
    
    return sos || [];
  }
  
  // ==================== HELPER FUNCTIONS ====================
  
  groupBy(array, key) {
    return array.reduce((result, item) => {
      const keyValue = item[key] || 'unknown';
      result[keyValue] = (result[keyValue] || 0) + 1;
      return result;
    }, {});
  }
  
  groupByMultiple(array, keys) {
    return array.reduce((result, item) => {
      const key = keys.map(k => item[k] || 'unknown').join('_');
      result[key] = (result[key] || 0) + 1;
      return result;
    }, {});
  }
  
  getCrowdColor(level) {
    const colors = {
      'LOW': '#22c55e',      // Green
      'MEDIUM': '#eab308',   // Yellow
      'HIGH': '#f97316',     // Orange
      'CRITICAL': '#ef4444'  // Red
    };
    return colors[level] || '#6b7280';
  }
}

module.exports = new DashboardService();