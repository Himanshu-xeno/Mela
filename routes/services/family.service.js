// =====================================================
// 🕉️ SANGAM SURAKSHA - FAMILY GROUP SERVICE
// =====================================================

const { supabase } = require('../config/supabase');
const { v4: uuidv4 } = require('uuid');

class FamilyService {
  
  // Generate unique group code
  generateGroupCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return code;
  }
  
  // Create family group
  async createFamilyGroup(data) {
    const { group_name, leader_id } = data;
    
    // Generate unique group code
    let groupCode = this.generateGroupCode();
    let isUnique = false;
    
    while (!isUnique) {
      const { data: existing } = await supabase
        .from('family_groups')
        .select('id')
        .eq('group_code', groupCode)
        .single();
      
      if (!existing) {
        isUnique = true;
      } else {
        groupCode = this.generateGroupCode();
      }
    }
    
    // Create group
    const { data: group, error } = await supabase
      .from('family_groups')
      .insert({
        id: uuidv4(),
        group_name,
        group_code: groupCode,
        leader_id,
        member_count: 1
      })
      .select()
      .single();
    
    if (error) throw error;
    
    // Add leader to group
    if (leader_id) {
      await supabase
        .from('users')
        .update({ family_group_id: group.id })
        .eq('id', leader_id);
    }
    
    return group;
  }
  
  // Get group by ID
  async getGroupById(groupId) {
    const { data: group, error } = await supabase
      .from('family_groups')
      .select(`
        *,
        leader:users!family_groups_leader_id_fkey(id, name, phone)
      `)
      .eq('id', groupId)
      .single();
    
    if (error) throw error;
    
    // Get members
    const { data: members } = await supabase
      .from('users')
      .select('id, name, phone, age, gender, last_known_sector_id, last_known_ghat_id, last_location_update')
      .eq('family_group_id', groupId);
    
    return {
      ...group,
      members: members || []
    };
  }
  
  // Get group by code
  async getGroupByCode(groupCode) {
    const { data: group, error } = await supabase
      .from('family_groups')
      .select('*')
      .eq('group_code', groupCode.toUpperCase())
      .single();
    
    if (error) throw error;
    return group;
  }
  
  // Join family group
  async joinGroup(groupCode, userId) {
    // Find group by code
    const group = await this.getGroupByCode(groupCode);
    
    if (!group) {
      throw new Error('Group not found');
    }
    
    // Check if group is full
    if (group.member_count >= 20) {
      throw new Error('Group is full (max 20 members)');
    }
    
    // Check if user already in a group
    const { data: user } = await supabase
      .from('users')
      .select('family_group_id')
      .eq('id', userId)
      .single();
    
    if (user?.family_group_id) {
      throw new Error('User already belongs to a group');
    }
    
    // Add user to group
    await supabase
      .from('users')
      .update({ family_group_id: group.id })
      .eq('id', userId);
    
    // Update member count
    await supabase
      .from('family_groups')
      .update({ 
        member_count: group.member_count + 1,
        updated_at: new Date().toISOString()
      })
      .eq('id', group.id);
    
    return this.getGroupById(group.id);
  }
  
  // Leave family group
  async leaveGroup(userId) {
    // Get user's current group
    const { data: user } = await supabase
      .from('users')
      .select('family_group_id')
      .eq('id', userId)
      .single();
    
    if (!user?.family_group_id) {
      throw new Error('User is not in any group');
    }
    
    const groupId = user.family_group_id;
    
    // Get group details
    const { data: group } = await supabase
      .from('family_groups')
      .select('*')
      .eq('id', groupId)
      .single();
    
    // Remove user from group
    await supabase
      .from('users')
      .update({ family_group_id: null })
      .eq('id', userId);
    
    // Update member count
    const newCount = Math.max(0, group.member_count - 1);
    
    if (newCount === 0) {
      // Delete group if no members
      await supabase
        .from('family_groups')
        .delete()
        .eq('id', groupId);
      
      return { message: 'Left group and group deleted (no members remaining)' };
    }
    
    await supabase
      .from('family_groups')
      .update({ 
        member_count: newCount,
        leader_id: group.leader_id === userId ? null : group.leader_id,
        updated_at: new Date().toISOString()
      })
      .eq('id', groupId);
    
    return { message: 'Successfully left the group' };
  }
  
  // Get member locations
  async getMemberLocations(groupId) {
    const { data: members, error } = await supabase
      .from('users')
      .select(`
        id,
        name,
        last_known_sector_id,
        last_known_ghat_id,
        last_location_update
      `)
      .eq('family_group_id', groupId);
    
    if (error) throw error;
    
    // Fetch sector and ghat names
    const locations = await Promise.all(members.map(async (member) => {
      let sectorName = null;
      let ghatName = null;
      
      if (member.last_known_sector_id) {
        const { data: sector } = await supabase
          .from('sectors')
          .select('name, name_hindi')
          .eq('id', member.last_known_sector_id)
          .single();
        sectorName = sector?.name_hindi || sector?.name;
      }
      
      if (member.last_known_ghat_id) {
        const { data: ghat } = await supabase
          .from('ghats')
          .select('name, name_hindi')
          .eq('id', member.last_known_ghat_id)
          .single();
        ghatName = ghat?.name_hindi || ghat?.name;
      }
      
      return {
        user_id: member.id,
        name: member.name,
        sector_name: sectorName,
        ghat_name: ghatName,
        last_location_update: member.last_location_update,
        is_online: member.last_location_update && 
          new Date(member.last_location_update) > new Date(Date.now() - 3600000) // Active in last hour
      };
    }));
    
    return locations;
  }
  
  // Update user location
  async updateMemberLocation(userId, sectorId, ghatId = null) {
    const { data, error } = await supabase
      .from('users')
      .update({
        last_known_sector_id: sectorId,
        last_known_ghat_id: ghatId,
        last_location_update: new Date().toISOString(),
        updated_at: new Date().toISOString()
      })
      .eq('id', userId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  }
  
  // Get user's group
  async getUserGroup(userId) {
    const { data: user } = await supabase
      .from('users')
      .select('family_group_id')
      .eq('id', userId)
      .single();
    
    if (!user?.family_group_id) {
      return null;
    }
    
    return this.getGroupById(user.family_group_id);
  }
  
  // Remove member from group (by leader)
  async removeMember(groupId, memberId, leaderId) {
    // Verify requester is leader
    const { data: group } = await supabase
      .from('family_groups')
      .select('leader_id')
      .eq('id', groupId)
      .single();
    
    if (group?.leader_id !== leaderId) {
      throw new Error('Only group leader can remove members');
    }
    
    // Remove member
    await supabase
      .from('users')
      .update({ family_group_id: null })
      .eq('id', memberId)
      .eq('family_group_id', groupId);
    
    // Update count
    await supabase.rpc('decrement_family_count', { group_id: groupId });
    
    return { message: 'Member removed successfully' };
  }
  
  // Transfer leadership
  async transferLeadership(groupId, currentLeaderId, newLeaderId) {
    const { data: group } = await supabase
      .from('family_groups')
      .select('leader_id')
      .eq('id', groupId)
      .single();
    
    if (group?.leader_id !== currentLeaderId) {
      throw new Error('Only current leader can transfer leadership');
    }
    
    // Verify new leader is in the group
    const { data: newLeader } = await supabase
      .from('users')
      .select('id')
      .eq('id', newLeaderId)
      .eq('family_group_id', groupId)
      .single();
    
    if (!newLeader) {
      throw new Error('New leader must be a group member');
    }
    
    const { data, error } = await supabase
      .from('family_groups')
      .update({ 
        leader_id: newLeaderId,
        updated_at: new Date().toISOString()
      })
      .eq('id', groupId)
      .select()
      .single();
    
    if (error) throw error;
    return data;
  }
}

module.exports = new FamilyService();