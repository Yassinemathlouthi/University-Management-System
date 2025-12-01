/**
 * SCHEDULE CONFLICT DETECTION ENGINE
 * 
 * This module provides validation functions to prevent scheduling conflicts:
 * - Teacher double-booking (same teacher, overlapping time)
 * - Room double-booking (same room, overlapping time)
 * - Group double-booking (same group, overlapping time)
 * - Room capacity overflow (group size > room capacity)
 * - Equipment requirements not met (TP/Lab needs specific equipment)
 * - Invalid time slots (must use predefined university slots)
 * 
 * All validation functions return: { valid: boolean, conflicts: array, message: string }
 */

const { query } = require('./db');

/**
 * Check if a teacher is available at the specified time
 * @param {string} teacherId - UUID of teacher
 * @param {number} dayOfWeek - 1=Monday ... 6=Saturday
 * @param {string} startTime - HH:MM:SS format
 * @param {string} endTime - HH:MM:SS format
 * @param {string} excludeSessionId - Optional: session ID to exclude (for updates)
 * @returns {Promise<{valid: boolean, conflicts: array}>}
 */
async function checkTeacherAvailability(teacherId, dayOfWeek, startTime, endTime, excludeSessionId = null) {
  try {
    let queryStr = `
      SELECT 
        ss.id,
        ss.day_of_week,
        ss.start_time,
        ss.end_time,
        c.name as course_name,
        s.name as subject_name,
        g.name as group_name,
        r.name as room_name,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name
      FROM schedule_sessions ss
      JOIN courses c ON ss.course_id = c.id
      LEFT JOIN subjects s ON ss.subject_id = s.id
      JOIN groups_tbl g ON ss.group_id = g.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      JOIN users u ON ss.teacher_id = u.id
      WHERE ss.teacher_id = ?
        AND ss.day_of_week = ?
        AND ss.is_active = TRUE
        AND NOT (ss.end_time <= ? OR ss.start_time >= ?)
    `;
    
    const params = [teacherId, dayOfWeek, startTime, endTime];
    
    if (excludeSessionId) {
      queryStr += ' AND ss.id != ?';
      params.push(excludeSessionId);
    }
    
    const conflicts = await query(queryStr, params);
    
    return {
      valid: conflicts.length === 0,
      conflicts: conflicts.map(c => ({
        type: 'teacher_conflict',
        sessionId: c.id,
        day: c.day_of_week,
        time: `${c.start_time} - ${c.end_time}`,
        details: `${c.teacher_name} teaches ${c.course_name} (${c.subject_name || 'N/A'}) to ${c.group_name} in ${c.room_name || 'TBD'}`
      }))
    };
  } catch (error) {
    console.error('Error checking teacher availability:', error);
    throw error;
  }
}

/**
 * Check if a room is available at the specified time
 */
async function checkRoomAvailability(roomId, dayOfWeek, startTime, endTime, excludeSessionId = null) {
  try {
    if (!roomId) {
      // No room specified (maybe online or TBD) - no conflict
      return { valid: true, conflicts: [] };
    }
    
    let query = `
      SELECT 
        ss.id,
        ss.day_of_week,
        ss.start_time,
        ss.end_time,
        c.name as course_name,
        s.name as subject_name,
        g.name as group_name,
        r.name as room_name,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name
      FROM schedule_sessions ss
      JOIN courses c ON ss.course_id = c.id
      LEFT JOIN subjects s ON ss.subject_id = s.id
      JOIN groups_tbl g ON ss.group_id = g.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      JOIN users u ON ss.teacher_id = u.id
      WHERE ss.room_id = ?
        AND ss.day_of_week = ?
        AND ss.is_active = TRUE
        AND NOT (ss.end_time <= ? OR ss.start_time >= ?)
    `;
    
    const params = [roomId, dayOfWeek, startTime, endTime];
    
    if (excludeSessionId) {
      query += ' AND ss.id != ?';
      params.push(excludeSessionId);
    }
    
    const [conflicts] = await query(query, params);
    
    return {
      valid: conflicts.length === 0,
      conflicts: conflicts.map(c => ({
        type: 'room_conflict',
        sessionId: c.id,
        day: c.day_of_week,
        time: `${c.start_time} - ${c.end_time}`,
        details: `${c.room_name} is occupied by ${c.teacher_name} teaching ${c.course_name} to ${c.group_name}`
      }))
    };
  } catch (error) {
    console.error('Error checking room availability:', error);
    throw error;
  }
}

/**
 * Check if a group is available at the specified time
 */
async function checkGroupAvailability(groupId, dayOfWeek, startTime, endTime, excludeSessionId = null) {
  try {
    let query = `
      SELECT 
        ss.id,
        ss.day_of_week,
        ss.start_time,
        ss.end_time,
        c.name as course_name,
        s.name as subject_name,
        g.name as group_name,
        r.name as room_name,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name
      FROM schedule_sessions ss
      JOIN courses c ON ss.course_id = c.id
      LEFT JOIN subjects s ON ss.subject_id = s.id
      JOIN groups_tbl g ON ss.group_id = g.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      JOIN users u ON ss.teacher_id = u.id
      WHERE ss.group_id = ?
        AND ss.day_of_week = ?
        AND ss.is_active = TRUE
        AND NOT (ss.end_time <= ? OR ss.start_time >= ?)
    `;
    
    const params = [groupId, dayOfWeek, startTime, endTime];
    
    if (excludeSessionId) {
      query += ' AND ss.id != ?';
      params.push(excludeSessionId);
    }
    
    const [conflicts] = await query(query, params);
    
    return {
      valid: conflicts.length === 0,
      conflicts: conflicts.map(c => ({
        type: 'group_conflict',
        sessionId: c.id,
        day: c.day_of_week,
        time: `${c.start_time} - ${c.end_time}`,
        details: `${c.group_name} has ${c.course_name} (${c.subject_name || 'N/A'}) with ${c.teacher_name} in ${c.room_name || 'TBD'}`
      }))
    };
  } catch (error) {
    console.error('Error checking group availability:', error);
    throw error;
  }
}

/**
 * Check if room has sufficient capacity for the group
 */
async function checkRoomCapacity(roomId, groupId) {
  try {
    if (!roomId) {
      // No room specified - skip capacity check
      return { valid: true, message: 'No room specified' };
    }
    
    // Get room capacity
    const [rooms] = await query('SELECT capacity, name FROM rooms WHERE id = ?', [roomId]);
    if (rooms.length === 0) {
      return { valid: false, message: 'Room not found' };
    }
    
    const roomCapacity = rooms[0].capacity || 30; // Default to 30 if null
    const roomName = rooms[0].name;
    
    // Get group size (count students in group)
    const [groupSize] = await query(`
      SELECT COUNT(*) as student_count, g.name as group_name
      FROM group_students gs
      JOIN groups_tbl g ON gs.group_id = g.id
      WHERE gs.group_id = ?
      GROUP BY gs.group_id
    `, [groupId]);
    
    if (groupSize.length === 0) {
      // No students in group yet - allow
      return { valid: true, message: 'Group has no students yet' };
    }
    
    const studentCount = groupSize[0].student_count;
    const groupName = groupSize[0].group_name;
    
    if (studentCount > roomCapacity) {
      return {
        valid: false,
        message: `Room ${roomName} capacity (${roomCapacity}) is insufficient for ${groupName} (${studentCount} students)`
      };
    }
    
    return {
      valid: true,
      message: `Room ${roomName} capacity (${roomCapacity}) is sufficient for ${groupName} (${studentCount} students)`
    };
  } catch (error) {
    console.error('Error checking room capacity:', error);
    throw error;
  }
}

/**
 * Check if room has required equipment for the session type
 * @param {string} roomId - Room UUID
 * @param {string} sessionType - 'Cours', 'TD', 'TP', etc.
 * @param {array} requiredEquipmentCodes - Optional: specific equipment codes required
 */
async function checkEquipmentRequirements(roomId, sessionType, requiredEquipmentCodes = []) {
  try {
    if (!roomId) {
      return { valid: true, missingEquipment: [], message: 'No room specified' };
    }
    
    // For TP (Travaux Pratiques) sessions, check lab equipment
    if (sessionType === 'TP') {
      const [roomEquipment] = await query(`
        SELECT et.code, et.name, re.is_functional
        FROM room_equipment re
        JOIN equipment_types et ON re.equipment_type_id = et.id
        WHERE re.room_id = ?
          AND et.is_required_for_labs = TRUE
      `, [roomId]);
      
      // Check if all required lab equipment is present and functional
      const [requiredLabEquipment] = await query(`
        SELECT code, name 
        FROM equipment_types 
        WHERE is_required_for_labs = TRUE AND is_active = TRUE
      `);
      
      const availableEquipment = roomEquipment
        .filter(e => e.is_functional)
        .map(e => e.code);
      
      const missingEquipment = requiredLabEquipment
        .filter(req => !availableEquipment.includes(req.code))
        .map(eq => ({ code: eq.code, name: eq.name }));
      
      if (missingEquipment.length > 0) {
        return {
          valid: false,
          missingEquipment,
          message: `Room missing required lab equipment: ${missingEquipment.map(e => e.name).join(', ')}`
        };
      }
    }
    
    // Check for specific equipment requirements
    if (requiredEquipmentCodes && requiredEquipmentCodes.length > 0) {
      const [roomEquipment] = await query(`
        SELECT et.code, et.name, re.is_functional
        FROM room_equipment re
        JOIN equipment_types et ON re.equipment_type_id = et.id
        WHERE re.room_id = ?
          AND et.code IN (?)
      `, [roomId, requiredEquipmentCodes]);
      
      const availableEquipment = roomEquipment
        .filter(e => e.is_functional)
        .map(e => e.code);
      
      const missingCodes = requiredEquipmentCodes.filter(code => !availableEquipment.includes(code));
      
      if (missingCodes.length > 0) {
        const [equipmentNames] = await query(`
          SELECT code, name FROM equipment_types WHERE code IN (?)
        `, [missingCodes]);
        
        return {
          valid: false,
          missingEquipment: equipmentNames,
          message: `Room missing required equipment: ${equipmentNames.map(e => e.name).join(', ')}`
        };
      }
    }
    
    return { valid: true, missingEquipment: [], message: 'All required equipment available' };
  } catch (error) {
    console.error('Error checking equipment requirements:', error);
    throw error;
  }
}

/**
 * Validate that the time slot matches predefined university slots
 */
async function validateTimeSlot(startTime, endTime) {
  try {
    const [slots] = await query(`
      SELECT id, name, start_time, end_time 
      FROM time_slots 
      WHERE start_time = ? AND end_time = ? AND is_active = TRUE
    `, [startTime, endTime]);
    
    if (slots.length === 0) {
      // Get all valid slots for suggestion
      const [validSlots] = await query(`
        SELECT name, start_time, end_time 
        FROM time_slots 
        WHERE is_active = TRUE 
        ORDER BY slot_order
      `);
      
      return {
        valid: false,
        message: 'Time slot does not match predefined university schedule',
        validSlots: validSlots.map(s => ({
          name: s.name,
          time: `${s.start_time.substring(0, 5)} - ${s.end_time.substring(0, 5)}`
        }))
      };
    }
    
    return { 
      valid: true, 
      slot: slots[0],
      message: `Valid time slot: ${slots[0].name}` 
    };
  } catch (error) {
    console.error('Error validating time slot:', error);
    throw error;
  }
}

/**
 * Comprehensive validation - check all constraints at once
 * @param {object} sessionData - { teacherId, roomId, groupId, dayOfWeek, startTime, endTime, sessionType }
 * @param {string} excludeSessionId - Optional: for update operations
 */
async function validateSession(sessionData, excludeSessionId = null) {
  try {
    const {
      teacherId,
      roomId,
      groupId,
      dayOfWeek,
      startTime,
      endTime,
      sessionType,
      requiredEquipmentCodes
    } = sessionData;
    
    // Run all validations in parallel
    const [
      teacherCheck,
      roomCheck,
      groupCheck,
      capacityCheck,
      equipmentCheck,
      timeSlotCheck
    ] = await Promise.all([
      checkTeacherAvailability(teacherId, dayOfWeek, startTime, endTime, excludeSessionId),
      checkRoomAvailability(roomId, dayOfWeek, startTime, endTime, excludeSessionId),
      checkGroupAvailability(groupId, dayOfWeek, startTime, endTime, excludeSessionId),
      checkRoomCapacity(roomId, groupId),
      checkEquipmentRequirements(roomId, sessionType, requiredEquipmentCodes),
      validateTimeSlot(startTime, endTime)
    ]);
    
    // Collect all conflicts
    const allConflicts = [
      ...teacherCheck.conflicts,
      ...roomCheck.conflicts,
      ...groupCheck.conflicts
    ];
    
    // Collect all validation errors
    const validationErrors = [];
    if (!capacityCheck.valid) validationErrors.push(capacityCheck.message);
    if (!equipmentCheck.valid) validationErrors.push(equipmentCheck.message);
    if (!timeSlotCheck.valid) validationErrors.push(timeSlotCheck.message);
    
    const isValid = 
      teacherCheck.valid && 
      roomCheck.valid && 
      groupCheck.valid && 
      capacityCheck.valid && 
      equipmentCheck.valid && 
      timeSlotCheck.valid;
    
    return {
      valid: isValid,
      conflicts: allConflicts,
      validationErrors,
      details: {
        teacher: teacherCheck,
        room: roomCheck,
        group: groupCheck,
        capacity: capacityCheck,
        equipment: equipmentCheck,
        timeSlot: timeSlotCheck
      }
    };
  } catch (error) {
    console.error('Error validating session:', error);
    throw error;
  }
}

module.exports = {
  checkTeacherAvailability,
  checkRoomAvailability,
  checkGroupAvailability,
  checkRoomCapacity,
  checkEquipmentRequirements,
  validateTimeSlot,
  validateSession
};
