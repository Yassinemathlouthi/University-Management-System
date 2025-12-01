/**
 * AUTO-SCHEDULER SERVICE
 * Intelligent schedule generation with conflict detection
 */

const { v4: uuidv4 } = require('uuid');
const { query } = require('./db');

class AutoScheduler {
  /**
   * Generate a complete weekly schedule for a group
   * @param {string} groupId - Target group ID
   * @param {object} options - Generation options
   * @returns {object} Generated schedule with sessions and metadata
   */
  async generateSchedule(groupId, options = {}) {
    const startTime = Date.now();
    const templateId = uuidv4();
    const warnings = [];
    const generatedSessions = [];
    let templateCreated = false;

    try {
      // Step 1: Load group and course data
      const groupData = await this.loadGroupData(groupId);
      if (!groupData) {
        throw new Error(`Group ${groupId} not found`);
      }

      // Step 2: Get all subjects for this group (filtered by department and specialty)
      const subjects = await this.getGroupSubjects(groupId, {
        department_id: options.department_id,
        specialty_id: options.specialty_id
      });
      if (subjects.length === 0) {
        warnings.push('No subjects found for this group with the specified filters');
        // Still create template even if no subjects
        await this.createTemplate(templateId, groupData, options);
        templateCreated = true;
        await this.logGeneration(templateId, {
          status: 'partial',
          sessionsCreated: 0,
          warnings: JSON.stringify(warnings),
          executionTimeMs: Date.now() - startTime
        });
        return { templateId, sessions: [], warnings };
      }

      // Step 3: Get available time slots
      const timeSlots = await query(`
        SELECT * FROM time_slots WHERE is_active = TRUE ORDER BY slot_order
      `);

      // Step 4: Create schedule template
      await this.createTemplate(templateId, groupData, options);
      templateCreated = true;

      // Step 5: Schedule subjects intelligently (max 18 sessions total)
      const MAX_SESSIONS = 18;
      
      // Filter out Stage/PFE (special subjects not for weekly schedule)
      const regularSubjects = subjects.filter(s => 
        !s.name.toLowerCase().includes('stage') && 
        !s.name.toLowerCase().includes('pfe')
      );
      
      // Limit to max 18 subjects
      const subjectsToSchedule = regularSubjects.slice(0, MAX_SESSIONS);
      
      // Categorize by session type
      const subjectsByType = {
        Cours: [],
        TD: [],
        TP: []
      };
      
      subjectsToSchedule.forEach(subject => {
        const types = this.determineSessionTypes(subject);
        types.forEach(type => {
          subjectsByType[type].push({ ...subject, preferred_type: type });
        });
      });
      
      // Schedule with intelligent distribution
      const scheduleOrder = this.createScheduleOrder(subjectsByType, MAX_SESSIONS);
      
      for (const item of scheduleOrder) {
        if (generatedSessions.length >= MAX_SESSIONS) break;
        
        const session = await this.scheduleSubject(
          item.subject,
          item.sessionType,
          groupId,
          timeSlots,
          generatedSessions,
          templateId,
          options.department_id
        );

        if (session) {
          generatedSessions.push(session);
        } else {
          warnings.push(`Impossible de planifier ${item.subject.name} (${item.sessionType})`);
        }
      }

      // Step 6: Update template with results
      await query(`
        UPDATE schedule_templates 
        SET total_sessions = ?, notes = ?
        WHERE id = ?
      `, [generatedSessions.length, JSON.stringify(warnings), templateId]);

      // Step 7: Log generation
      await this.logGeneration(templateId, {
        status: warnings.length > 0 ? 'partial' : 'success',
        sessionsCreated: generatedSessions.length,
        conflictsDetected: 0,
        warnings: JSON.stringify(warnings),
        executionTimeMs: Date.now() - startTime
      });

      return {
        templateId,
        sessions: generatedSessions,
        warnings,
        stats: {
          totalSessions: generatedSessions.length,
          subjectsScheduled: subjects.length,
          executionTime: Date.now() - startTime
        }
      };

    } catch (error) {
      // Only log if template was created
      if (templateCreated) {
        try {
          await this.logGeneration(templateId, {
            status: 'failed',
            errorMessage: error.message,
            executionTimeMs: Date.now() - startTime
          });
        } catch (logError) {
          console.error('Failed to log generation error:', logError);
        }
      }
      throw error;
    }
  }

  /**
   * Load group data with relationships
   */
  async loadGroupData(groupId) {
    const results = await query(`
      SELECT 
        g.*,
        l.program_id AS specialty_id,
        p.name AS specialty_name,
        p.department_id AS department_id,
        d.name AS department_name
      FROM groups_tbl g
      LEFT JOIN levels l ON g.level_id = l.id
      LEFT JOIN programs p ON l.program_id = p.id
      LEFT JOIN departments d ON p.department_id = d.id
      WHERE g.id = ?
    `, [groupId]);

    return results[0] || null;
  }

  /**
   * Get all subjects/courses for a group
   * Now filters by department and specialty (program)
   */
  async getGroupSubjects(groupId, options = {}) {
    let sql = `
      SELECT DISTINCT
        s.id,
        s.name,
        s.code,
        s.hours_per_week,
        t.user_id AS teacher_id,
        CONCAT(u.first_name, ' ', u.last_name) AS teacher_name
      FROM subjects s
      INNER JOIN levels l ON s.level_id = l.id
      INNER JOIN groups_tbl g ON g.level_id = l.id
      LEFT JOIN teacher_subjects ts ON s.id = ts.subject_id
      LEFT JOIN teachers t ON ts.teacher_id = t.id
      LEFT JOIN users u ON t.user_id = u.id
      WHERE g.id = ?
    `;
    
    const params = [groupId];
    
    // Filter by department if provided
    if (options.department_id) {
      sql += ` AND t.department_id = ?`;
      params.push(options.department_id);
    }
    
    // Filter by specialty (program) if provided
    if (options.specialty_id) {
      sql += ` AND s.program_id = ?`;
      params.push(options.specialty_id);
    }
    
    sql += ` ORDER BY s.name`;
    
    return await query(sql, params);
  }

  /**
   * Determine how many sessions needed per week
   */
  getSessionsNeeded(subject, sessionType) {
    const hoursPerWeek = subject.hours_per_week || 3;
    // Each session is 1.5 hours (90 minutes)
    return Math.ceil(hoursPerWeek / 1.5);
  }

  /**
   * Determine what session types a subject needs (Cours, TD, TP)
   */
  determineSessionTypes(subject) {
    const types = [];
    const name = subject.name.toLowerCase();
    
    // Check subject name for indicators
    if (name.includes('tp') || name.includes('pratique') || name.includes('labo')) {
      types.push('TP');
    }
    if (name.includes('td') || name.includes('travaux dirigés')) {
      types.push('TD');
    }
    
    // Default to Cours if no specific type found
    if (types.length === 0) {
      types.push('Cours');
    }
    
    return types.slice(0, 1); // Return only 1 type per subject for now (avoid duplicates)
  }

  /**
   * Create intelligent schedule order mixing types and distributing across days
   */
  createScheduleOrder(subjectsByType, maxSessions) {
    const order = [];
    const { Cours, TD, TP } = subjectsByType;
    
    // Calculate distribution (roughly 50% Cours, 30% TD, 20% TP)
    const coursLimit = Math.floor(maxSessions * 0.5);
    const tdLimit = Math.floor(maxSessions * 0.3);
    const tpLimit = Math.floor(maxSessions * 0.2);
    
    // Interleave session types for better distribution
    const coursToAdd = Cours.slice(0, coursLimit);
    const tdToAdd = TD.slice(0, tdLimit);
    const tpToAdd = TP.slice(0, tpLimit);
    
    // Mix them: Cours -> TD -> TP -> Cours -> TD -> ...
    const maxLength = Math.max(coursToAdd.length, tdToAdd.length, tpToAdd.length);
    
    for (let i = 0; i < maxLength; i++) {
      if (i < coursToAdd.length) {
        order.push({ subject: coursToAdd[i], sessionType: 'Cours' });
      }
      if (i < tdToAdd.length) {
        order.push({ subject: tdToAdd[i], sessionType: 'TD' });
      }
      if (i < tpToAdd.length) {
        order.push({ subject: tpToAdd[i], sessionType: 'TP' });
      }
    }
    
    return order.slice(0, maxSessions);
  }

  /**
   * Schedule a single subject session
   */
  async scheduleSubject(subject, sessionType, groupId, timeSlots, existingSessions, templateId, departmentId = null) {
    // Get preferred days based on session type
    const preferredDays = this.getPreferredDays(sessionType);

    // Try each day
    for (const day of preferredDays) {
      // Try each time slot
      for (const timeSlot of timeSlots) {
        // Check if this slot is already used in generated sessions
        const slotUsed = existingSessions.some(s => 
          s.day_of_week === day && s.start_time === timeSlot.start_time
        );

        if (slotUsed) continue;

        // Check for conflicts in database
        const hasConflict = await this.checkConflict(
          day,
          timeSlot.start_time,
          timeSlot.end_time,
          subject.teacher_id,
          null, // room will be assigned later
          groupId
        );

        if (!hasConflict) {
          // Find available room (filtered by department if provided)
          const room = await this.findAvailableRoom(day, timeSlot.start_time, timeSlot.end_time, sessionType, departmentId);

          // Create session - use NULL for schedule_id and course_id since this is auto-generated
          const sessionId = uuidv4();
          
          await query(`
            INSERT INTO schedule_sessions (
              id, template_id, schedule_id, course_id, subject_id, teacher_id, room_id,
              group_id, day_of_week, start_time, end_time,
              session_type, is_active
            ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?, ?, ?, ?, TRUE)
          `, [
            sessionId,
            templateId,
            subject.id,
            subject.teacher_id,
            room?.id || null,
            groupId,
            day,
            timeSlot.start_time,
            timeSlot.end_time,
            sessionType
          ]);

          return {
            id: sessionId,
            day_of_week: day,
            start_time: timeSlot.start_time,
            end_time: timeSlot.end_time,
            subject_name: subject.name,
            teacher_name: subject.teacher_name,
            room_name: room?.name,
            session_type: sessionType
          };
        }
      }
    }

    return null; // Could not schedule
  }

  /**
   * Get preferred days based on session type
   */
  getPreferredDays(sessionType) {
    // Cours (theory) - prefer Monday-Wednesday
    if (sessionType === 'Cours') {
      return [1, 2, 3, 4, 5, 6];
    }
    // TD - balanced
    if (sessionType === 'TD') {
      return [2, 3, 4, 5, 1, 6];
    }
    // TP (practical) - prefer afternoons, later in week
    if (sessionType === 'TP') {
      return [4, 5, 3, 6, 2, 1];
    }
    return [1, 2, 3, 4, 5, 6];
  }

  /**
   * Check for scheduling conflicts
   */
  async checkConflict(dayOfWeek, startTime, endTime, teacherId, roomId, groupId) {
    const conflicts = await query(`
      SELECT id FROM schedule_sessions
      WHERE day_of_week = ?
        AND start_time = ?
        AND end_time = ?
        AND is_active = TRUE
        AND (
          teacher_id = ?
          OR room_id = ?
          OR group_id = ?
        )
    `, [dayOfWeek, startTime, endTime, teacherId, roomId, groupId]);

    return conflicts.length > 0;
  }

  /**
   * Find available room for session
   * Now filters by department if provided
   */
  async findAvailableRoom(dayOfWeek, startTime, endTime, sessionType, departmentId = null) {
    // Get room type name based on session type
    const roomTypeName = sessionType === 'TP' ? 'Laboratoire' : 'Salle de Cours';

    let sql = `
      SELECT r.* 
      FROM rooms r
      INNER JOIN room_types rt ON r.room_type_id = rt.id
      WHERE rt.name = ?
        AND r.is_available = TRUE
    `;
    
    const params = [roomTypeName];
    
    // Filter by department if provided
    if (departmentId) {
      sql += ` AND r.department_id = ?`;
      params.push(departmentId);
    }
    
    sql += `
        AND r.id NOT IN (
          SELECT room_id FROM schedule_sessions
          WHERE day_of_week = ?
            AND start_time = ?
            AND end_time = ?
            AND is_active = TRUE
            AND room_id IS NOT NULL
        )
      LIMIT 1
    `;
    
    params.push(dayOfWeek, startTime, endTime);

    const availableRooms = await query(sql, params);

    return availableRooms[0] || null;
  }

  /**
   * Create schedule template
   */
  async createTemplate(templateId, groupData, options) {
    const name = options.name || `EDT ${groupData.name} - ${new Date().toLocaleDateString('fr-FR')}`;

    await query(`
      INSERT INTO schedule_templates (
        id, name, description, department_id, specialty_id, group_id,
        created_by, is_auto_generated, status, week_start_date
      ) VALUES (?, ?, ?, ?, ?, ?, ?, TRUE, 'draft', CURDATE())
    `, [
      templateId,
      name,
      options.description || 'Généré automatiquement',
      groupData.department_id,
      groupData.specialty_id,
      groupData.id,
      options.userId || null
    ]);
  }

  /**
   * Log generation attempt
   */
  async logGeneration(templateId, logData) {
    await query(`
      INSERT INTO schedule_generation_log (
        id, template_id, generated_by, status, sessions_created,
        conflicts_detected, warnings, error_message, execution_time_ms
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      uuidv4(),
      templateId,
      logData.generatedBy || null,
      logData.status || 'success',
      logData.sessionsCreated || 0,
      logData.conflictsDetected || 0,
      logData.warnings || null,
      logData.errorMessage || null,
      logData.executionTimeMs || 0
    ]);
  }
}

module.exports = new AutoScheduler();
