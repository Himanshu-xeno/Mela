// =====================================================
// 🕉️ SANGAM SURAKSHA - CROWD MONITORING SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const notificationsService = require('./notifications.service');

class CrowdService {
  
  // Get all sectors with crowd data
  async getAllSectorsCrowdData() {
    const { data, error } = await supabase
      .from('sectors')
      .select('*')
      .order('sector_number');
    
    if (error) throw error;
    
    return data.map(sector => ({
      ...sector,
      percentage: Math.round((sector.current_count / sector.max_capacity) * 100),
      available_capacity: sector.max_capacity - sector.current_count
    }));
  }
  
  // Get sector crowd data by ID
  async getSectorCrowdData(sectorId) {
    const { data: sector, error } = await supabase
      .from('sectors')
      .select(`
        *,
        ghats(*)
      `)
      .eq('id', sectorId)
      .single();
    
    if (error) throw error;
    
    return {
      ...sector,
      percentage: Math.round((sector.current_count / sector.max_capacity) * 100),
      available_capacity: sector.max_capacity - sector.current_count,
      ghats: sector.ghats.map(ghat => ({
        ...ghat,
        percentage: Math.round((ghat.current_count / ghat.max_capacity) * 100)
      }))
    };
  }
  
  // Get all ghats crowd data
  async getAllGhatsCrowdData() {
    const { data, error } = await supabase
      .from('ghats')
      .select(`
        *,
        sector:sectors(name, sector_number)
      `)
      .order('name');
    
    if (error) throw error;
    
    return data.map(ghat => ({
      ...ghat,
      percentage: Math.round((ghat.current_count / ghat.max_capacity) * 100),
      available_capacity: ghat.max_capacity - ghat.current_count
    }));
  }
  
  // Update crowd count (entry/exit)
  async updateCrowdCount(data) {
    const { sector_id, ghat_id, entry_count = 0, exit_count = 0, absolute_count } = data;
    
    if (sector_id) {
      return this.updateSectorCount(sector_id, entry_count, exit_count, absolute_count);
    }
    
    if (ghat_id) {
      return this.updateGhatCount(ghat_id, entry_count, exit_count, absolute_count);
    }
    
    throw new Error('Either sector_id or ghat_id is required');
  }
  
  // Update sector crowd count
  async updateSectorCount(sectorId, entryCount, exitCount, absoluteCount) {
    // Get current sector data
    const { data: sector, error: fetchError } = await supabase
      .from('sectors')
      .select('*')
      .eq('id', sectorId)
      .single();
    
    if (fetchError) throw fetchError;
    
    let newCount;
    if (absoluteCount !== undefined) {
      newCount = absoluteCount;
    } else {
      newCount = sector.current_count + entryCount - exitCount;
    }
    
    // Ensure count doesn't go negative
    newCount = Math.max(0, newCount);
    
    // Calculate crowd level
    const crowdLevel = this.calculateCrowdLevel(
      newCount, 
      sector.max_capacity, 
      sector.warning_threshold, 
      sector.critical_threshold
    );
    
    // Update sector
    const { data: updated, error } = await supabase
      .from('sectors')
      .update({
        current_count: newCount,
        crowd_level: crowdLevel,
        updated_at: new Date().toISOString()
      })
      .eq('id', sectorId)
      .select()
      .single();
    
    if (error) throw error;
    
    // Send alert if crowd level is high or critical
    if (crowdLevel === 'HIGH' || crowdLevel === 'CRITICAL') {
      await notificationsService.sendCrowdCongestionAlert(sectorId, crowdLevel);
    }
    
    return {
      ...updated,
      percentage: Math.round((updated.current_count / updated.max_capacity) * 100),
      previous_count: sector.current_count
    };
  }
  
  // Update ghat crowd count
  async updateGhatCount(ghatId, entryCount, exitCount, absoluteCount) {
    // Get current ghat data
    const { data: ghat, error: fetchError } = await supabase
      .from('ghats')
      .select('*')
      .eq('id', ghatId)
      .single();
    
    if (fetchError) throw fetchError;
    
    let newCount;
    if (absoluteCount !== undefined) {
      newCount = absoluteCount;
    } else {
      newCount = ghat.current_count + entryCount - exitCount;
    }
    
    newCount = Math.max(0, newCount);
    
    const crowdLevel = this.calculateCrowdLevel(
      newCount,
      ghat.max_capacity,
      ghat.warning_threshold,
      ghat.critical_threshold
    );
    
    const { data: updated, error } = await supabase
      .from('ghats')
      .update({
        current_count: newCount,
        crowd_level: crowdLevel,
        updated_at: new Date().toISOString()
      })
      .eq('id', ghatId)
      .select()
      .single();
    
    if (error) throw error;
    
    // Also update parent sector
    await this.recalculateSectorCount(ghat.sector_id);
    
    return {
      ...updated,
      percentage: Math.round((updated.current_count / updated.max_capacity) * 100),
      previous_count: ghat.current_count
    };
  }
  
  // Recalculate sector count from ghats
  async recalculateSectorCount(sectorId) {
    const { data: ghats, error } = await supabase
      .from('ghats')
      .select('current_count')
      .eq('sector_id', sectorId);
    
    if (error) throw error;
    
    const totalCount = ghats.reduce((sum, ghat) => sum + ghat.current_count, 0);
    
    const { data: sector } = await supabase
      .from('sectors')
      .select('max_capacity, warning_threshold, critical_threshold')
      .eq('id', sectorId)
      .single();
    
    const crowdLevel = this.calculateCrowdLevel(
      totalCount,
      sector.max_capacity,
      sector.warning_threshold,
      sector.critical_threshold
    );
    
    await supabase
      .from('sectors')
      .update({
        current_count: totalCount,
        crowd_level: crowdLevel,
        updated_at: new Date().toISOString()
      })
      .eq('id', sectorId);
  }
  
  // Calculate crowd level
  calculateCrowdLevel(currentCount, maxCapacity, warningThreshold, criticalThreshold) {
    const percentage = (currentCount / maxCapacity) * 100;
    
    const critical = criticalThreshold || 90;
    const warning = warningThreshold || 70;
    
    if (percentage >= critical) return 'CRITICAL';
    if (percentage >= warning) return 'HIGH';
    if (percentage >= 50) return 'MEDIUM';
    return 'LOW';
  }
  
  // Get crowd heatmap data
  async getCrowdHeatmap() {
    const { data: sectors, error } = await supabase
      .from('sectors')
      .select('id, name, name_hindi, latitude, longitude, current_count, max_capacity, crowd_level')
      .not('latitude', 'is', null)
      .not('longitude', 'is', null);
    
    if (error) throw error;
    
    return sectors.map(sector => ({
      sector_id: sector.id,
      sector_name: sector.name_hindi || sector.name,
      latitude: sector.latitude,
      longitude: sector.longitude,
      density: Math.round((sector.current_count / sector.max_capacity) * 100),
      crowd_level: sector.crowd_level,
      risk_level: this.getRiskLevel(sector.crowd_level)
    }));
  }
  
  // Get risk level from crowd level
  getRiskLevel(crowdLevel) {
    const mapping = {
      'LOW': 'low',
      'MEDIUM': 'medium',
      'HIGH': 'high',
      'CRITICAL': 'critical'
    };
    return mapping[crowdLevel] || 'low';
  }
  
  // Get congestion zones (for police dashboard)
  async getCongestionZones() {
    const { data, error } = await supabase
      .from('sectors')
      .select('*')
      .in('crowd_level', ['HIGH', 'CRITICAL'])
      .order('crowd_level', { ascending: false });
    
    if (error) throw error;
    
    return data.map(sector => ({
      ...sector,
      percentage: Math.round((sector.current_count / sector.max_capacity) * 100),
      risk_level: this.getRiskLevel(sector.crowd_level)
    }));
  }
  
  // Get real-time statistics
  async getRealTimeStats() {
    const { data: sectors, error } = await supabase
      .from('sectors')
      .select('current_count, max_capacity, crowd_level');
    
    if (error) throw error;
    
    const totalCurrentCount = sectors.reduce((sum, s) => sum + s.current_count, 0);
    const totalMaxCapacity = sectors.reduce((sum, s) => sum + s.max_capacity, 0);
    
    const crowdLevelCounts = {
      low: sectors.filter(s => s.crowd_level === 'LOW').length,
      medium: sectors.filter(s => s.crowd_level === 'MEDIUM').length,
      high: sectors.filter(s => s.crowd_level === 'HIGH').length,
      critical: sectors.filter(s => s.crowd_level === 'CRITICAL').length
    };
    
    return {
      total_pilgrims: totalCurrentCount,
      total_capacity: totalMaxCapacity,
      overall_percentage: Math.round((totalCurrentCount / totalMaxCapacity) * 100),
      sectors_count: sectors.length,
      crowd_level_distribution: crowdLevelCounts,
      timestamp: new Date().toISOString()
    };
  }
  
  // Enforce slot during peak hours
  async enforceSlotRestrictions(ghatId) {
    const { data: ghat, error } = await supabase
      .from('ghats')
      .select('*')
      .eq('id', ghatId)
      .single();
    
    if (error) throw error;
    
    // If crowd level is critical, require slot booking
    if (ghat.crowd_level === 'CRITICAL' || ghat.crowd_level === 'HIGH') {
      return {
        slot_required: true,
        message: 'Due to high crowd, slot booking is mandatory for bathing.',
        crowd_level: ghat.crowd_level,
        current_count: ghat.current_count,
        max_capacity: ghat.max_capacity
      };
    }
    
    return {
      slot_required: false,
      message: 'Open for bathing without slot.',
      crowd_level: ghat.crowd_level,
      current_count: ghat.current_count,
      max_capacity: ghat.max_capacity
    };
  }
}

module.exports = new CrowdService();