const { query } = require('./db');

// Get student schedule (NEW: group-based sessions)
async function getStudentSchedule(req, res) {
  try {
    const { studentId } = req.params;
    
    console.log('[Schedules] Getting schedule for student user_id:', studentId);
    
    // Get student's group(s) - need to join through students table since studentId param is user_id
    const studentGroups = await query(`
      SELECT DISTINCT g.id, g.name, g.level_id, g.program_id
      FROM students s
      JOIN group_students gs ON s.id = gs.student_id
      JOIN groups_tbl g ON gs.group_id = g.id
      WHERE s.user_id = ? AND gs.is_active = TRUE
    `, [studentId]);
    
    if (!studentGroups || studentGroups.length === 0) {
      console.log('[Schedules] Student not assigned to any group');
      return res.json({ 
        sessions: [], 
        groups: [],
        message: 'Vous n\'êtes pas encore assigné à un groupe' 
      });
    }
    
    const groupIds = studentGroups.map(g => g.id);
    console.log('[Schedules] Student groups:', groupIds);
    
    // Get all sessions for student's group(s)
    const placeholders = groupIds.map(() => '?').join(',');
    const sessions = await query(`
      SELECT 
        ss.*,
        s.name as subject_name,
        s.code as subject_code,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        r.name as room_name,
        r.code as room_code,
        r.building,
        r.floor,
        g.name as group_name
      FROM schedule_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      LEFT JOIN users u ON ss.teacher_id = u.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      WHERE ss.group_id IN (${placeholders})
        AND ss.is_active = TRUE
      ORDER BY ss.day_of_week, ss.start_time
    `, groupIds);
    
    console.log(`[Schedules] Found ${sessions.length} sessions for student`);
    
    res.json({
      sessions: sessions || [],
      groups: studentGroups,
      message: sessions.length === 0 ? 'Aucune séance programmée pour le moment' : null
    });
    
  } catch (error) {
    console.error('[Schedules] Get student schedule error:', error);
    res.json({ 
      sessions: [], 
      groups: [],
      error: 'Failed to fetch schedule' 
    });
  }
}

// Get teacher schedule
async function getTeacherSchedule(req, res) {
  try {
    const { teacherId } = req.params;
    const schedule = await query(`
      SELECT s.*, c.code as course_code, c.name as course_name,
             r.name as room_name, r.building,
             COUNT(DISTINCT e.student_id) as student_count
      FROM schedules s
      JOIN courses c ON s.course_id = c.id
      LEFT JOIN rooms r ON s.room_id = r.id
      LEFT JOIN enrollments e ON c.id = e.course_id AND e.status = 'active'
      WHERE c.teacher_id = ?
      GROUP BY s.id
      ORDER BY 
        FIELD(s.day_of_week, 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'),
        s.start_time
    `, [teacherId]);
    res.json(schedule);
  } catch (error) {
    console.error('Get teacher schedule error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch schedule' });
  }
}

// Get today's schedule
async function getTodaySchedule(req, res) {
  try {
    const { userId } = req.params;
    const dayOfWeek = new Date().getDay(); // 0=Sunday, 1=Monday, etc.
    
    console.log('[Schedules] Getting today schedule for user_id:', userId, 'day:', dayOfWeek);
    
    // Check if user is student or teacher
    const userRoles = await query(`
      SELECT r.code FROM user_roles ur
      JOIN roles r ON ur.role_id = r.id
      WHERE ur.user_id = ?
    `, [userId]);
    
    const isStudent = userRoles.some(r => r.code === 'student');
    const isTeacher = userRoles.some(r => r.code === 'teacher');
    
    let schedule = [];
    
    if (isStudent) {
      // Get student record ID from user_id
      const studentRows = await query('SELECT id FROM students WHERE user_id = ?', [userId]);
      
      if (!studentRows || studentRows.length === 0) {
        console.log('[Schedules] Student not found for user_id:', userId);
        return res.json([]);
      }
      
      const studentRecordId = studentRows[0].id;
      console.log('[Schedules] Found student record id:', studentRecordId);
      
      // Get student's group IDs
      const groupRows = await query(`
        SELECT group_id FROM group_students 
        WHERE student_id = ? AND is_active = TRUE
      `, [studentRecordId]);
      
      if (!groupRows || groupRows.length === 0) {
        console.log('[Schedules] No active groups for student');
        return res.json([]);
      }
      
      const groupIds = groupRows.map(g => g.group_id);
      console.log('[Schedules] Student belongs to groups:', groupIds);
      
      // Get today's schedule from schedule_sessions
      const placeholders = groupIds.map(() => '?').join(',');
      schedule = await query(`
        SELECT ss.*, 
               sub.name as subject_name, sub.code as subject_code,
               CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
               r.name as room_name, r.building
        FROM schedule_sessions ss
        JOIN subjects sub ON ss.subject_id = sub.id
        LEFT JOIN teachers t ON ss.teacher_id = t.id
        LEFT JOIN users u ON t.user_id = u.id
        LEFT JOIN rooms r ON ss.room_id = r.id
        WHERE ss.group_id IN (${placeholders}) 
        AND ss.day_of_week = ?
        AND ss.is_active = TRUE
        ORDER BY ss.start_time
      `, [...groupIds, dayOfWeek]);
      
      console.log('[Schedules] Found', schedule.length, 'sessions for today');
    } else if (isTeacher) {
      schedule = await query(`
        SELECT s.*, c.code as course_code, sub.name as course_name,
               r.name as room_name
        FROM schedules s
        JOIN courses c ON s.course_id = c.id
        JOIN subjects sub ON c.subject_id = sub.id
        LEFT JOIN rooms r ON s.room_id = r.id
        LEFT JOIN teachers t ON c.teacher_id = t.id
        WHERE t.user_id = ? AND s.day_of_week = ?
        ORDER BY s.start_time
      `, [userId, dayOfWeek]);
    }
    
    res.json(schedule || []);
  } catch (error) {
    console.error('[Schedules] Get today schedule error:', error);
    res.json([]); // Return empty array instead of error for better UX
  }
}

// Get student exams
async function getStudentExams(req, res) {
  try {
    const { studentId } = req.params;
    
    console.log('[Schedules] Getting exams for student user_id:', studentId);
    
    // First get student record ID from user_id
    const studentRows = await query('SELECT id FROM students WHERE user_id = ?', [studentId]);
    
    if (!studentRows || studentRows.length === 0) {
      console.log('[Schedules] Student not found for user_id:', studentId, '- returning empty array');
      return res.json([]); // Return empty array instead of 404
    }
    
    const studentRecordId = studentRows[0].id;
    console.log('[Schedules] Found student record id:', studentRecordId);
    
    const exams = await query(`
      SELECT e.*, c.code as course_code, sub.name as course_name,
             r.name as room_name, r.building,
             DATEDIFF(e.exam_date, CURDATE()) as days_until
      FROM exams e
      JOIN courses c ON e.course_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN enrollments en ON c.id = en.course_id
      LEFT JOIN rooms r ON e.room_id = r.id
      WHERE en.student_id = ? AND en.status = 'active' AND e.exam_date >= CURDATE()
      ORDER BY e.exam_date, e.exam_time
    `, [studentRecordId]);
    
    console.log('[Schedules] Returning', exams.length, 'exams for student');
    res.json(exams || []);
  } catch (error) {
    console.error('[Schedules] Get student exams error:', error);
    console.error('[Schedules] Error details:', error.message);
    // Return empty array instead of error for better UX
    res.json([]);
  }
}

// Get user tasks
async function getUserTasks(req, res) {
  try {
    const { userId } = req.params;
    const tasks = await query(`
      SELECT t.*, CONCAT(u.first_name, ' ', u.last_name) as created_by_name
      FROM tasks t
      LEFT JOIN users u ON t.created_by = u.id
      WHERE t.assigned_to = ?
      ORDER BY 
        FIELD(t.status, 'in_progress', 'pending', 'completed', 'cancelled'),
        FIELD(t.priority, 'high', 'medium', 'low'),
        t.due_date
    `, [userId]);
    res.json(tasks);
  } catch (error) {
    console.error('Get user tasks error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch tasks' });
  }
}

// Get recent activities
async function getRecentActivities(req, res) {
  try {
    const activities = await query(`
      SELECT a.*, CONCAT(u.first_name, ' ', u.last_name) as user_name
      FROM activity_log a
      LEFT JOIN users u ON a.user_id = u.id
      ORDER BY a.created_at DESC
      LIMIT 10
    `);
    res.json(activities);
  } catch (error) {
    console.error('Get activities error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch activities' });
  }
}

// ==================== SCHEDULE PROPOSALS ====================

// Create schedule proposal (teacher)
async function createProposal(req, res) {
  try {
    const teacherId = req.headers['x-user-id'];
    const { departmentId, payload } = req.body;
    
    if (!departmentId || !payload) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'departmentId and payload are required' 
      });
    }
    
    const id = require('crypto').randomUUID();
    await query(
      'INSERT INTO schedule_proposals (id, department_id, teacher_id, payload) VALUES (?, ?, ?, ?)',
      [id, departmentId, teacherId, JSON.stringify(payload)]
    );
    
    const created = await query('SELECT * FROM schedule_proposals WHERE id = ?', [id]);
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Create proposal error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create proposal' });
  }
}

// Get proposals for department (director)
async function getDepartmentProposals(req, res) {
  try {
    const { departmentId } = req.params;
    const { status } = req.query;
    
    let sql = `
      SELECT sp.*, 
             CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
             u.email as teacher_email,
             CONCAT(r.first_name, ' ', r.last_name) as reviewer_name
      FROM schedule_proposals sp
      JOIN users u ON sp.teacher_id = u.id
      LEFT JOIN users r ON sp.reviewer_id = r.id
      WHERE sp.department_id = ?
    `;
    const params = [departmentId];
    
    if (status) {
      sql += ' AND sp.status = ?';
      params.push(status);
    }
    
    sql += ' ORDER BY sp.created_at DESC';
    
    const proposals = await query(sql, params);
    res.json(proposals);
  } catch (error) {
    console.error('Get proposals error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch proposals' });
  }
}

// Approve proposal (director)
async function approveProposal(req, res) {
  try {
    const { id } = req.params;
    const { comment } = req.body;
    const reviewerId = req.headers['x-user-id'];
    
    await query(
      'UPDATE schedule_proposals SET status = "approved", reviewer_id = ?, review_comment = ?, decided_at = NOW() WHERE id = ?',
      [reviewerId, comment, id]
    );
    
    const updated = await query('SELECT * FROM schedule_proposals WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Approve proposal error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to approve proposal' });
  }
}

// Reject proposal (director)
async function rejectProposal(req, res) {
  try {
    const { id } = req.params;
    const { comment } = req.body;
    const reviewerId = req.headers['x-user-id'];
    
    await query(
      'UPDATE schedule_proposals SET status = "rejected", reviewer_id = ?, review_comment = ?, decided_at = NOW() WHERE id = ?',
      [reviewerId, comment, id]
    );
    
    const updated = await query('SELECT * FROM schedule_proposals WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Reject proposal error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to reject proposal' });
  }
}

// ==================== SCHEDULE CRUD WITH CONFLICT CHECK ====================

// Create schedule with conflict detection (director)
async function createSchedule(req, res) {
  try {
    const { courseId, groupId, roomId, date, startTime, endTime, dayOfWeek, departmentId } = req.body;
    
    if (!courseId || !groupId || !date || !startTime || !endTime) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'Required fields: courseId, groupId, date, startTime, endTime' 
      });
    }
    
    // Check conflicts
    const conflicts = await checkConflicts(courseId, groupId, roomId, date, startTime, endTime);
    
    if (conflicts.length > 0) {
      return res.status(409).json({ 
        error: 'Conflict', 
        message: 'Schedule conflicts detected',
        conflicts 
      });
    }
    
    const id = require('crypto').randomUUID();
    await query(
      'INSERT INTO schedules (id, course_id, group_id, room_id, date, start_time, end_time, day_of_week, department_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      [id, courseId, groupId, roomId, date, startTime, endTime, dayOfWeek, departmentId]
    );
    
    const created = await query('SELECT * FROM schedules WHERE id = ?', [id]);
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Create schedule error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create schedule' });
  }
}

// Get conflicts for department
async function getConflicts(req, res) {
  try {
    const { departmentId, from, to } = req.query;
    
    if (!departmentId) {
      return res.status(400).json({ error: 'BadRequest', message: 'departmentId is required' });
    }
    
    const fromDate = from || new Date().toISOString().split('T')[0];
    const toDate = to || new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];
    
    // Room conflicts
    const roomConflicts = await query(`
      SELECT s1.id as schedule1_id, s2.id as schedule2_id, s1.date, s1.start_time, s1.end_time,
             r.name as room_name, 'room' as conflict_type
      FROM schedules s1
      JOIN schedules s2 ON s1.room_id = s2.room_id 
        AND s1.date = s2.date
        AND s1.id < s2.id
        AND s1.start_time < s2.end_time 
        AND s1.end_time > s2.start_time
      JOIN rooms r ON s1.room_id = r.id
      WHERE s1.department_id = ?
      AND s1.date BETWEEN ? AND ?
    `, [departmentId, fromDate, toDate]);
    
    // Teacher conflicts
    const teacherConflicts = await query(`
      SELECT s1.id as schedule1_id, s2.id as schedule2_id, s1.date, s1.start_time, s1.end_time,
             CONCAT(u.first_name, ' ', u.last_name) as teacher_name, 'teacher' as conflict_type
      FROM schedules s1
      JOIN schedules s2 ON s1.date = s2.date AND s1.id < s2.id
      JOIN courses c1 ON s1.course_id = c1.id
      JOIN courses c2 ON s2.course_id = c2.id
      JOIN users u ON c1.teacher_id = u.id
      WHERE c1.teacher_id = c2.teacher_id
        AND s1.start_time < s2.end_time 
        AND s1.end_time > s2.start_time
        AND s1.department_id = ?
        AND s1.date BETWEEN ? AND ?
    `, [departmentId, fromDate, toDate]);
    
    // Group conflicts
    const groupConflicts = await query(`
      SELECT s1.id as schedule1_id, s2.id as schedule2_id, s1.date, s1.start_time, s1.end_time,
             g.nom as group_name, 'group' as conflict_type
      FROM schedules s1
      JOIN schedules s2 ON s1.group_id = s2.group_id 
        AND s1.date = s2.date
        AND s1.id < s2.id
        AND s1.start_time < s2.end_time 
        AND s1.end_time > s2.start_time
      JOIN groups_tbl g ON s1.group_id = g.id
      WHERE s1.department_id = ?
      AND s1.date BETWEEN ? AND ?
    `, [departmentId, fromDate, toDate]);
    
    res.json({
      roomConflicts,
      teacherConflicts,
      groupConflicts,
      total: roomConflicts.length + teacherConflicts.length + groupConflicts.length
    });
  } catch (error) {
    console.error('Get conflicts error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch conflicts' });
  }
}

// Helper: Check conflicts for a schedule
async function checkConflicts(courseId, groupId, roomId, date, startTime, endTime) {
  const conflicts = [];
  
  // Room conflict
  if (roomId) {
    const roomConflict = await query(`
      SELECT id FROM schedules 
      WHERE room_id = ? AND date = ?
      AND start_time < ? AND end_time > ?
    `, [roomId, date, endTime, startTime]);
    
    if (roomConflict.length > 0) {
      conflicts.push({ type: 'room', message: 'Room already booked for this time' });
    }
  }
  
  // Teacher conflict
  const course = await query('SELECT teacher_id FROM courses WHERE id = ?', [courseId]);
  if (course.length > 0 && course[0].teacher_id) {
    const teacherConflict = await query(`
      SELECT s.id FROM schedules s
      JOIN courses c ON s.course_id = c.id
      WHERE c.teacher_id = ? AND s.date = ?
      AND s.start_time < ? AND s.end_time > ?
    `, [course[0].teacher_id, date, endTime, startTime]);
    
    if (teacherConflict.length > 0) {
      conflicts.push({ type: 'teacher', message: 'Teacher has another class at this time' });
    }
  }
  
  // Group conflict
  const groupConflict = await query(`
    SELECT id FROM schedules 
    WHERE group_id = ? AND date = ?
    AND start_time < ? AND end_time > ?
  `, [groupId, date, endTime, startTime]);
  
  if (groupConflict.length > 0) {
    conflicts.push({ type: 'group', message: 'Group has another class at this time' });
  }
  
  return conflicts;
}

// ============================================================================
// EXAM MANAGEMENT WITH NOTIFICATIONS
// ============================================================================

const axios = require('axios');
const crypto = require('crypto');

const NOTIFICATIONS_SERVICE_URL = process.env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:5013';

// Helper: Notify enrolled students about exam
async function notifyEnrolledStudents(courseId, notificationData) {
  try {
    // Get all enrolled students
    const students = await query(`
      SELECT DISTINCT s.user_id, u.first_name, u.last_name, u.email
      FROM enrollments e
      JOIN students s ON e.student_id = s.id
      JOIN users u ON s.user_id = u.id
      WHERE e.course_id = ? AND e.status = 'active'
    `, [courseId]);

    console.log(`[Exams] Notifying ${students.length} students for course ${courseId}`);

    // Send notification to each student
    for (const student of students) {
      try {
        await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
          userId: student.user_id,
          type: notificationData.type,
          title: notificationData.title,
          body: notificationData.body,
          meta: JSON.stringify(notificationData.meta)
        }, { timeout: 3000 });
      } catch (err) {
        console.warn(`Failed to notify student ${student.user_id}:`, err.message);
      }
    }

    return students.length;
  } catch (error) {
    console.error('[Exams] Notification error:', error.message);
    return 0;
  }
}

// Create exam
async function createExam(req, res) {
  try {
    const { courseId, title, examType, examDate, startTime, durationMinutes, roomId, maxScore, instructions } = req.body;
    const createdBy = req.headers['x-user-id'];

    // Validation
    if (!courseId || !title || !examType || !examDate || !startTime) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'courseId, title, examType, examDate, and startTime are required' 
      });
    }

    // Check if course exists
    const [course] = await query(`
      SELECT c.id, c.code, s.name as subject_name, s.code as subject_code
      FROM courses c
      JOIN subjects s ON c.subject_id = s.id
      WHERE c.id = ?
    `, [courseId]);

    if (!course) {
      return res.status(404).json({ error: 'NotFound', message: 'Course not found' });
    }

    // Check for room conflicts if room specified
    if (roomId) {
      const roomConflicts = await query(`
        SELECT id FROM exams 
        WHERE room_id = ? AND exam_date = ? 
        AND start_time < DATE_ADD(?, INTERVAL ? MINUTE)
        AND DATE_ADD(start_time, INTERVAL duration_minutes MINUTE) > ?
      `, [roomId, examDate, startTime, durationMinutes || 120, startTime]);

      if (roomConflicts.length > 0) {
        return res.status(409).json({ 
          error: 'Conflict', 
          message: 'Room is already booked for another exam at this time' 
        });
      }
    }

    const examId = crypto.randomUUID();

    await query(`
      INSERT INTO exams (
        id, course_id, title, exam_type, exam_date, start_time, 
        duration_minutes, room_id, max_score, instructions, created_by
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      examId, courseId, title, examType, examDate, startTime,
      durationMinutes || 120, roomId || null, maxScore || 20.00,
      instructions || null, createdBy
    ]);

    // Get created exam with details
    const [createdExam] = await query(`
      SELECT e.*, c.code as course_code, s.name as subject_name, r.name as room_name
      FROM exams e
      JOIN courses c ON e.course_id = c.id
      JOIN subjects s ON c.subject_id = s.id
      LEFT JOIN rooms r ON e.room_id = r.id
      WHERE e.id = ?
    `, [examId]);

    // Notify enrolled students
    const notifiedCount = await notifyEnrolledStudents(courseId, {
      type: 'exam_created',
      title: 'Nouvel examen planifié',
      body: `Examen ${examType.toUpperCase()} pour ${course.subject_name} le ${examDate} à ${startTime}`,
      meta: {
        exam_id: examId,
        course_id: courseId,
        exam_type: examType,
        exam_date: examDate,
        start_time: startTime,
        duration: durationMinutes || 120
      }
    });

    console.log(`[Exams] Created exam ${examId}, notified ${notifiedCount} students`);

    res.status(201).json({
      success: true,
      message: `Exam created and ${notifiedCount} students notified`,
      exam: createdExam
    });

  } catch (error) {
    console.error('Create exam error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create exam' });
  }
}

// Update exam
async function updateExam(req, res) {
  try {
    const { id } = req.params;
    const { title, examType, examDate, startTime, durationMinutes, roomId, maxScore, instructions } = req.body;

    // Get existing exam
    const [existingExam] = await query(`
      SELECT e.*, c.code as course_code, s.name as subject_name
      FROM exams e
      JOIN courses c ON e.course_id = c.id
      JOIN subjects s ON c.subject_id = s.id
      WHERE e.id = ?
    `, [id]);

    if (!existingExam) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found' });
    }

    // Build update query
    const updates = [];
    const values = [];

    if (title) { updates.push('title = ?'); values.push(title); }
    if (examType) { updates.push('exam_type = ?'); values.push(examType); }
    if (examDate) { updates.push('exam_date = ?'); values.push(examDate); }
    if (startTime) { updates.push('start_time = ?'); values.push(startTime); }
    if (durationMinutes) { updates.push('duration_minutes = ?'); values.push(durationMinutes); }
    if (roomId !== undefined) { updates.push('room_id = ?'); values.push(roomId); }
    if (maxScore) { updates.push('max_score = ?'); values.push(maxScore); }
    if (instructions !== undefined) { updates.push('instructions = ?'); values.push(instructions); }

    if (updates.length === 0) {
      return res.status(400).json({ error: 'ValidationError', message: 'No fields to update' });
    }

    values.push(id);
    await query(`UPDATE exams SET ${updates.join(', ')} WHERE id = ?`, values);

    // Get updated exam
    const [updatedExam] = await query(`
      SELECT e.*, c.code as course_code, s.name as subject_name, r.name as room_name
      FROM exams e
      JOIN courses c ON e.course_id = c.id
      JOIN subjects s ON c.subject_id = s.id
      LEFT JOIN rooms r ON e.room_id = r.id
      WHERE e.id = ?
    `, [id]);

    // Notify students of changes
    const changes = [];
    if (examDate && examDate !== existingExam.exam_date) changes.push(`Date: ${examDate}`);
    if (startTime && startTime !== existingExam.start_time) changes.push(`Heure: ${startTime}`);
    if (roomId && roomId !== existingExam.room_id) changes.push('Salle modifiée');

    if (changes.length > 0) {
      await notifyEnrolledStudents(existingExam.course_id, {
        type: 'exam_updated',
        title: 'Examen modifié',
        body: `L'examen ${existingExam.exam_type.toUpperCase()} de ${existingExam.subject_name} a été modifié: ${changes.join(', ')}`,
        meta: {
          exam_id: id,
          course_id: existingExam.course_id,
          changes: changes.join(', ')
        }
      });
    }

    res.json({
      success: true,
      message: 'Exam updated successfully',
      exam: updatedExam
    });

  } catch (error) {
    console.error('Update exam error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update exam' });
  }
}

// Delete/Cancel exam
async function deleteExam(req, res) {
  try {
    const { id } = req.params;

    // Get exam details before deletion
    const [exam] = await query(`
      SELECT e.*, c.code as course_code, s.name as subject_name
      FROM exams e
      JOIN courses c ON e.course_id = c.id
      JOIN subjects s ON c.subject_id = s.id
      WHERE e.id = ?
    `, [id]);

    if (!exam) {
      return res.status(404).json({ error: 'NotFound', message: 'Exam not found' });
    }

    // Delete exam
    await query('DELETE FROM exams WHERE id = ?', [id]);

    // Notify students of cancellation (high priority)
    await notifyEnrolledStudents(exam.course_id, {
      type: 'exam_cancelled',
      title: '⚠️ Examen annulé',
      body: `L'examen ${exam.exam_type.toUpperCase()} de ${exam.subject_name} prévu le ${exam.exam_date} a été annulé`,
      meta: {
        exam_id: id,
        course_id: exam.course_id,
        original_date: exam.exam_date,
        original_time: exam.start_time
      }
    });

    res.json({
      success: true,
      message: 'Exam cancelled and students notified'
    });

  } catch (error) {
    console.error('Delete exam error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to delete exam' });
  }
}

// Get exams for a course
async function getCourseExams(req, res) {
  try {
    const { courseId } = req.params;

    const exams = await query(`
      SELECT e.*, r.name as room_name, r.building,
             CONCAT(u.first_name, ' ', u.last_name) as created_by_name
      FROM exams e
      LEFT JOIN rooms r ON e.room_id = r.id
      LEFT JOIN users u ON e.created_by = u.id
      WHERE e.course_id = ?
      ORDER BY e.exam_date, e.start_time
    `, [courseId]);

    res.json(exams);

  } catch (error) {
    console.error('Get course exams error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch course exams' });
  }
}

// Get upcoming exams (for reminders)
async function getUpcomingExams(req, res) {
  try {
    const days = parseInt(req.query.days) || 7;

    const exams = await query(`
      SELECT e.*, c.code as course_code, s.name as subject_name,
             r.name as room_name,
             COUNT(DISTINCT en.student_id) as enrolled_count
      FROM exams e
      JOIN courses c ON e.course_id = c.id
      JOIN subjects s ON c.subject_id = s.id
      LEFT JOIN rooms r ON e.room_id = r.id
      LEFT JOIN enrollments en ON c.id = en.course_id AND en.status = 'active'
      WHERE e.exam_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
      GROUP BY e.id
      ORDER BY e.exam_date, e.start_time
    `, [days]);

    res.json(exams);

  } catch (error) {
    console.error('Get upcoming exams error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch upcoming exams' });
  }
}

// ========================================================================
// NEW SCHEDULE SYSTEM ENDPOINTS - Admin Schedule Management
// ========================================================================

const validator = require('./schedule-validator');
const { v4: uuidv4 } = require('uuid');

/**
 * GET /api/schedules/admin/sessions
 * Get all schedule sessions with filters for admin
 */
async function getAdminSessions(req, res) {
  try {
    const { department, program, group, teacher, room, dayOfWeek } = req.query;
    
    let conditions = ['ss.is_active = TRUE'];
    let params = [];
    
    if (group) {
      conditions.push('ss.group_id = ?');
      params.push(group);
    }
    if (teacher) {
      conditions.push('ss.teacher_id = ?');
      params.push(teacher);
    }
    if (room) {
      conditions.push('ss.room_id = ?');
      params.push(room);
    }
    if (dayOfWeek) {
      conditions.push('ss.day_of_week = ?');
      params.push(dayOfWeek);
    }
    
    const whereClause = conditions.join(' AND ');
    
    // Simplified query without complex joins
    const sessions = await query(`
      SELECT 
        ss.*,
        s.name as subject_name,
        s.code as subject_code,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        u.email as teacher_email,
        r.name as room_name,
        r.code as room_code,
        r.building,
        r.floor,
        g.name as group_name
      FROM schedule_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      LEFT JOIN users u ON ss.teacher_id = u.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      WHERE ${whereClause}
      ORDER BY ss.day_of_week, ss.start_time
    `, params);
    
    res.json(sessions);
  } catch (error) {
    console.error('Get admin sessions error:', error);
    console.error('Error details:', error.message);
    console.error('Query params:', req.query);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to fetch sessions',
      details: error.message 
    });
  }
}

/**
 * POST /api/schedules/admin/sessions
 * Create new schedule session - Simplified version
 */
async function createScheduleSession(req, res) {
  try {
    const {
      subject_id,
      teacher_id,
      room_id,
      group_id,
      day_of_week,
      start_time,
      end_time,
      session_type,
      notes
    } = req.body;
    
    console.log('Creating session with data:', req.body);
    
    // Validate required fields
    if (!subject_id || !teacher_id || !room_id || !group_id || !day_of_week || !start_time || !end_time) {
      return res.status(400).json({
        error: 'ValidationError',
        message: 'Missing required fields',
        required: ['subject_id', 'teacher_id', 'room_id', 'group_id', 'day_of_week', 'start_time', 'end_time']
      });
    }
    
    // ========================================
    // CONFLICT DETECTION
    // ========================================
    
    const conflicts = [];
    
    // Check for time overlap conflicts
    const existingSessions = await query(`
      SELECT 
        ss.*,
        s.name as subject_name, s.code as subject_code,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        r.code as room_code, r.name as room_name,
        g.name as group_name
      FROM schedule_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      LEFT JOIN users u ON ss.teacher_id = u.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      WHERE ss.is_active = TRUE
        AND ss.day_of_week = ?
        AND (
          (ss.start_time < ? AND ss.end_time > ?) OR
          (ss.start_time < ? AND ss.end_time > ?) OR
          (ss.start_time >= ? AND ss.end_time <= ?)
        )
    `, [day_of_week, end_time, start_time, end_time, end_time, start_time, end_time]);
    
    console.log(`🔍 Found ${existingSessions.length} potentially conflicting sessions`);
    
    // Check for teacher conflicts
    const teacherConflicts = existingSessions.filter(s => s.teacher_id === teacher_id);
    if (teacherConflicts.length > 0) {
      teacherConflicts.forEach(conflict => {
        conflicts.push({
          type: 'teacher',
          severity: 'error',
          message: `L'enseignant ${conflict.teacher_name} a déjà une séance à ce créneau`,
          details: {
            subject: `${conflict.subject_code} - ${conflict.subject_name}`,
            group: conflict.group_name,
            time: `${conflict.start_time.substring(0,5)} - ${conflict.end_time.substring(0,5)}`,
            room: `${conflict.room_code} - ${conflict.room_name}`,
            session_type: conflict.session_type
          }
        });
      });
    }
    
    // Check for room conflicts
    const roomConflicts = existingSessions.filter(s => s.room_id === room_id);
    if (roomConflicts.length > 0) {
      roomConflicts.forEach(conflict => {
        conflicts.push({
          type: 'room',
          severity: 'error',
          message: `La salle ${conflict.room_code} - ${conflict.room_name} est déjà occupée`,
          details: {
            subject: `${conflict.subject_code} - ${conflict.subject_name}`,
            teacher: conflict.teacher_name,
            group: conflict.group_name,
            time: `${conflict.start_time.substring(0,5)} - ${conflict.end_time.substring(0,5)}`,
            session_type: conflict.session_type
          }
        });
      });
    }
    
    // Check for group conflicts
    const groupConflicts = existingSessions.filter(s => s.group_id === group_id);
    if (groupConflicts.length > 0) {
      groupConflicts.forEach(conflict => {
        conflicts.push({
          type: 'group',
          severity: 'error',
          message: `Le groupe ${conflict.group_name} a déjà une séance à ce créneau`,
          details: {
            subject: `${conflict.subject_code} - ${conflict.subject_name}`,
            teacher: conflict.teacher_name,
            time: `${conflict.start_time.substring(0,5)} - ${conflict.end_time.substring(0,5)}`,
            room: `${conflict.room_code} - ${conflict.room_name}`,
            session_type: conflict.session_type
          }
        });
      });
    }
    
    // If conflicts exist, return error with details
    if (conflicts.length > 0) {
      console.log('❌ Conflicts detected:', conflicts.length);
      return res.status(409).json({
        error: 'ConflictError',
        message: 'Impossible de créer cette séance : des conflits ont été détectés',
        conflicts: conflicts,
        suggestion: 'Veuillez choisir un autre créneau horaire, enseignant ou salle'
      });
    }
    
    console.log('✅ No conflicts detected, proceeding with creation');
    
    // ========================================
    // CREATE SESSION (No conflicts detected)
    // ========================================
    
    const sessionId = uuidv4();
    const scheduleId = uuidv4();
    
    // First, find or create a course for this subject/teacher/year/semester
    const currentYear = '2024-2025';
    const currentMonth = new Date().getMonth() + 1;
    const currentSemester = (currentMonth >= 9 || currentMonth <= 1) ? 1 : 2;
    
    // Note: teacher_id from frontend is actually user_id (references users.id)
    // But courses.teacher_id references teachers.id, so we need to look up the teacher record
    const teacherRecord = await query(`
      SELECT id FROM teachers WHERE user_id = ? AND is_active = TRUE
    `, [teacher_id]);
    
    if (teacherRecord.length === 0) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'Teacher not found or inactive' 
      });
    }
    
    const teacherTableId = teacherRecord[0].id;
    
    // Check if course already exists
    let courseResult = await query(`
      SELECT id FROM courses 
      WHERE subject_id = ? 
        AND teacher_id = ? 
        AND academic_year = ? 
        AND semester = ?
    `, [subject_id, teacherTableId, currentYear, currentSemester]);
    
    let courseId;
    if (courseResult.length > 0) {
      courseId = courseResult[0].id;
      console.log('Using existing course:', courseId);
    } else {
      // Create a new course
      courseId = uuidv4();
      
      // Get subject code for course code
      const subjectInfo = await query(`SELECT code FROM subjects WHERE id = ?`, [subject_id]);
      const courseCode = subjectInfo[0]?.code || `COURSE-${Date.now()}`;
      
      await query(`
        INSERT INTO courses (id, code, subject_id, teacher_id, academic_year, semester, max_students, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, 30, NOW(), NOW())
      `, [courseId, courseCode, subject_id, teacherTableId, currentYear, currentSemester]);
      
      console.log('Created new course:', courseId);
    }
    
    // Create parent schedule record
    await query(`
      INSERT INTO schedules (id, course_id, group_id, room_id, day_of_week, start_time, end_time, session_type, academic_year, semester, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
    `, [scheduleId, courseId, group_id, room_id, day_of_week, start_time, end_time, session_type || 'Cours', currentYear, currentSemester]);
    
    // Create schedule session (teacher_id here references users.id, which is correct)
    await query(`
      INSERT INTO schedule_sessions (
        id, schedule_id, course_id, subject_id, teacher_id, room_id, group_id,
        day_of_week, start_time, end_time, session_type, notes, 
        is_active, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, TRUE, NOW())
    `, [
      sessionId, scheduleId, courseId, subject_id, teacher_id, room_id, group_id,
      day_of_week, start_time, end_time, session_type || 'Cours', notes
    ]);
    
    // Fetch created session with details
    const [createdSession] = await query(`
      SELECT 
        ss.*,
        s.name as subject_name,
        s.code as subject_code,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        r.name as room_name,
        r.code as room_code,
        g.name as group_name
      FROM schedule_sessions ss
      LEFT JOIN subjects s ON ss.subject_id = s.id
      LEFT JOIN users u ON ss.teacher_id = u.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      WHERE ss.id = ?
    `, [sessionId]);
    
    console.log('Session created successfully:', createdSession);
    
    res.status(201).json({
      message: 'Session created successfully',
      session: createdSession || { id: sessionId }
    });
  } catch (error) {
    console.error('Create session error:', error);
    console.error('Error details:', error.message);
    console.error('Request body:', req.body);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to create session',
      details: error.message 
    });
  }
}

/**
 * PUT /api/schedules/admin/sessions/:id
 * Update schedule session with conflict validation
 */
async function updateScheduleSession(req, res) {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    // Get current session
    const [currentSession] = await query('SELECT * FROM schedule_sessions WHERE id = ?', [id]);
    if (!currentSession) {
      return res.status(404).json({ error: 'NotFound', message: 'Session not found' });
    }
    
    // Validate conflicts if time/resource changes
    if (updates.teacher_id || updates.room_id || updates.group_id || updates.day_of_week || updates.start_time || updates.end_time) {
      const validation = await validator.validateSession({
        teacherId: updates.teacher_id || currentSession.teacher_id,
        roomId: updates.room_id || currentSession.room_id,
        groupId: updates.group_id || currentSession.group_id,
        dayOfWeek: updates.day_of_week || currentSession.day_of_week,
        startTime: updates.start_time || currentSession.start_time,
        endTime: updates.end_time || currentSession.end_time,
        sessionType: updates.session_type || currentSession.session_type
      }, id);
      
      if (!validation.valid) {
        return res.status(409).json({
          error: 'ConflictError',
          message: 'Update would create conflicts',
          conflicts: validation.conflicts,
          validationErrors: validation.validationErrors
        });
      }
    }
    
    // Build update query
    const updateFields = [];
    const updateValues = [];
    const allowedFields = ['course_id', 'subject_id', 'teacher_id', 'room_id', 'group_id', 
                           'day_of_week', 'start_time', 'end_time', 'session_type', 'week_type', 'notes'];
    
    allowedFields.forEach(field => {
      if (updates[field] !== undefined) {
        updateFields.push(`${field} = ?`);
        updateValues.push(updates[field]);
      }
    });
    
    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'No fields to update' });
    }
    
    updateValues.push(id);
    await query(`
      UPDATE schedule_sessions 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, updateValues);
    
    // Determine change type
    let changeType = 'updated';
    if (updates.teacher_id) changeType = 'teacher_changed';
    else if (updates.room_id) changeType = 'room_changed';
    else if (updates.start_time || updates.end_time || updates.day_of_week) changeType = 'time_changed';
    
    // Log change
    const [groupStudents] = await query('SELECT COUNT(*) as count FROM group_students WHERE group_id = ?', [currentSession.group_id]);
    await query(`
      INSERT INTO schedule_change_log (
        id, schedule_session_id, change_type, old_values, new_values, changed_by, affected_students_count
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `, [uuidv4(), id, changeType, JSON.stringify(currentSession), JSON.stringify(updates), updates.changed_by, groupStudents[0].count]);
    
    // Fetch updated session
    const [updatedSession] = await query(`
      SELECT 
        ss.*,
        c.name as course_name,
        s.name as subject_name,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        r.name as room_name,
        g.name as group_name
      FROM schedule_sessions ss
      JOIN courses c ON ss.course_id = c.id
      LEFT JOIN subjects s ON ss.subject_id = s.id
      JOIN users u ON ss.teacher_id = u.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      JOIN groups_tbl g ON ss.group_id = g.id
      WHERE ss.id = ?
    `, [id]);
    
    res.json({
      message: 'Session updated successfully',
      session: updatedSession
    });
  } catch (error) {
    console.error('Update session error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update session' });
  }
}

/**
 * DELETE /api/schedules/admin/sessions/:id
 * Delete schedule session (soft delete)
 */
async function deleteScheduleSession(req, res) {
  try {
    const { id } = req.params;
    const { deleted_by } = req.body;
    
    const sessions = await query('SELECT * FROM schedule_sessions WHERE id = ?', [id]);
    if (sessions.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Session not found' });
    }
    
    const session = sessions[0];
    
    // Soft delete
    await query('UPDATE schedule_sessions SET is_active = FALSE WHERE id = ?', [id]);
    
    // Try to log deletion (optional - don't fail if table doesn't exist)
    try {
      const groupStudents = await query('SELECT COUNT(*) as count FROM group_students WHERE group_id = ?', [session.group_id]);
      await query(`
        INSERT INTO schedule_change_log (
          id, schedule_session_id, change_type, old_values, changed_by, affected_students_count
        ) VALUES (?, ?, 'deleted', ?, ?, ?)
      `, [uuidv4(), id, JSON.stringify(session), deleted_by || null, groupStudents[0]?.count || 0]);
    } catch (logError) {
      console.warn('Could not log deletion (table may not exist):', logError.message);
    }
    
    res.json({ message: 'Session deleted successfully' });
  } catch (error) {
    console.error('Delete session error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to delete session' });
  }
}

/**
 * GET /api/schedules/admin/time-slots
 * Get all time slots without validation
 */
async function getTimeSlots(req, res) {
  try {
    const timeSlots = await query(`
      SELECT * FROM time_slots WHERE is_active = TRUE ORDER BY slot_order
    `);
    res.json(timeSlots);
  } catch (error) {
    console.error('Get time slots error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch time slots' });
  }
}

/**
 * GET /api/schedules/admin/available-slots
 * Get available time slots for given constraints
 */
async function getAvailableSlots(req, res) {
  try {
    const { day, teacher_id, room_id, group_id } = req.query;
    
    if (!day) {
      return res.status(400).json({ error: 'BadRequest', message: 'day parameter required' });
    }
    
    // Get all time slots
    const timeSlots = await query(`
      SELECT * FROM time_slots WHERE is_active = TRUE ORDER BY slot_order
    `);
    
    // Check availability for each slot
    const availableSlots = [];
    
    for (const slot of timeSlots) {
      const validation = await validator.validateSession({
        teacherId: teacher_id,
        roomId: room_id,
        groupId: group_id,
        dayOfWeek: parseInt(day),
        startTime: slot.start_time,
        endTime: slot.end_time,
        sessionType: 'Cours'
      });
      
      availableSlots.push({
        slot: {
          id: slot.id,
          name: slot.name,
          start_time: slot.start_time,
          end_time: slot.end_time,
          period: slot.period
        },
        available: validation.valid,
        conflicts: validation.conflicts,
        issues: validation.validationErrors
      });
    }
    
    res.json(availableSlots);
  } catch (error) {
    console.error('Get available slots error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to check availability' });
  }
}

/**
 * GET /api/schedules/admin/equipment-types
 * Get all equipment types
 */
async function getEquipmentTypes(req, res) {
  try {
    const equipmentTypes = await query(`
      SELECT * FROM equipment_types 
      WHERE is_active = TRUE 
      ORDER BY 
        CASE 
          WHEN is_required_for_labs = TRUE THEN 0
          ELSE 1
        END,
        name
    `);
    res.json(equipmentTypes);
  } catch (error) {
    console.error('Get equipment types error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch equipment types' });
  }
}

/**
 * POST /api/schedules/admin/rooms/:roomId/equipment
 * Assign equipment to room
 */
async function assignEquipmentToRoom(req, res) {
  try {
    const { roomId } = req.params;
    const { equipment_type_id, quantity, purchase_date, warranty_expiry } = req.body;
    
    // Check if already exists
    const [existing] = await query(`
      SELECT id FROM room_equipment WHERE room_id = ? AND equipment_type_id = ?
    `, [roomId, equipment_type_id]);
    
    if (existing) {
      return res.status(409).json({ error: 'ConflictError', message: 'Equipment already assigned to this room' });
    }
    
    const id = uuidv4();
    await query(`
      INSERT INTO room_equipment (id, room_id, equipment_type_id, quantity, purchase_date, warranty_expiry)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [id, roomId, equipment_type_id, quantity || 1, purchase_date, warranty_expiry]);
    
    // Fetch created record with equipment details
    const [created] = await query(`
      SELECT re.*, et.name, et.code, et.icon, r.name as room_name
      FROM room_equipment re
      JOIN equipment_types et ON re.equipment_type_id = et.id
      JOIN rooms r ON re.room_id = r.id
      WHERE re.id = ?
    `, [id]);
    
    res.status(201).json(created);
  } catch (error) {
    console.error('Assign equipment error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to assign equipment' });
  }
}

/**
 * PUT /api/schedules/admin/room-equipment/:id
 * Update room equipment status
 */
async function updateRoomEquipment(req, res) {
  try {
    const { id } = req.params;
    const { quantity, is_functional, last_maintenance_date, next_maintenance_date, condition_notes } = req.body;
    
    const updateFields = [];
    const updateValues = [];
    
    if (quantity !== undefined) {
      updateFields.push('quantity = ?');
      updateValues.push(quantity);
    }
    if (is_functional !== undefined) {
      updateFields.push('is_functional = ?');
      updateValues.push(is_functional);
    }
    if (last_maintenance_date) {
      updateFields.push('last_maintenance_date = ?');
      updateValues.push(last_maintenance_date);
    }
    if (next_maintenance_date) {
      updateFields.push('next_maintenance_date = ?');
      updateValues.push(next_maintenance_date);
    }
    if (condition_notes !== undefined) {
      updateFields.push('condition_notes = ?');
      updateValues.push(condition_notes);
    }
    
    if (updateFields.length === 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'No fields to update' });
    }
    
    updateValues.push(id);
    await query(`
      UPDATE room_equipment 
      SET ${updateFields.join(', ')}, updated_at = CURRENT_TIMESTAMP 
      WHERE id = ?
    `, updateValues);
    
    const [updated] = await query(`
      SELECT re.*, et.name, et.code, r.name as room_name
      FROM room_equipment re
      JOIN equipment_types et ON re.equipment_type_id = et.id
      JOIN rooms r ON re.room_id = r.id
      WHERE re.id = ?
    `, [id]);
    
    res.json(updated);
  } catch (error) {
    console.error('Update room equipment error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update equipment' });
  }
}

/**
 * DELETE /api/schedules/admin/room-equipment/:id
 * Remove equipment from room
 */
async function deleteRoomEquipment(req, res) {
  try {
    const { id } = req.params;
    await query('DELETE FROM room_equipment WHERE id = ?', [id]);
    res.json({ message: 'Equipment removed from room' });
  } catch (error) {
    console.error('Delete room equipment error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to remove equipment' });
  }
}

/**
 * GET /api/schedules/admin/rooms/:roomId/equipment
 * Get all equipment assigned to a room
 */
async function getRoomEquipment(req, res) {
  try {
    const { roomId } = req.params;
    
    const equipment = await query(`
      SELECT 
        re.*,
        et.name,
        et.name_ar,
        et.code,
        et.icon,
        et.is_required_for_labs
      FROM room_equipment re
      JOIN equipment_types et ON re.equipment_type_id = et.id
      WHERE re.room_id = ?
      ORDER BY et.is_required_for_labs DESC, et.name
    `, [roomId]);
    
    res.json(equipment);
  } catch (error) {
    console.error('Get room equipment error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch room equipment' });
  }
}

// Get subjects for a specific group (filtered by department and program)
async function getGroupSubjects(req, res) {
  try {
    const { groupId } = req.params;
    const { semester } = req.query; // Optional semester filter (1 or 2)
    
    console.log('🔍 getGroupSubjects called with:', { groupId, semester });
    
    let subjectQuery = `
      SELECT DISTINCT s.id, s.code, s.name, s.department_id, s.credits, s.semester,
             d.name as department_name
      FROM subjects s
      INNER JOIN departments d ON s.department_id = d.id
      WHERE s.program_id = (SELECT program_id FROM groups_tbl WHERE id = ?)
        AND s.level_id = (SELECT level_id FROM groups_tbl WHERE id = ?)`;
    
    const params = [groupId, groupId];
    
    // Add semester filter if provided
    if (semester && (semester === '1' || semester === '2')) {
      subjectQuery += ' AND s.semester = ?';
      params.push(parseInt(semester));
    }
    
    subjectQuery += ' ORDER BY s.code';
    
    console.log('📝 Query params:', params);
    const subjects = await query(subjectQuery, params);
    console.log('✅ Found subjects:', subjects.length);
    
    res.json(subjects);
  } catch (error) {
    console.error('❌ Get group subjects error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch subjects' });
  }
}

// Get teachers who can teach a specific subject
async function getSubjectTeachers(req, res) {
  try {
    const { subjectId } = req.params;
    const { academicYear = '2024-2025' } = req.query;
    
    const teachers = await query(`
      SELECT DISTINCT t.id, t.user_id,
             CONCAT(u.first_name, ' ', u.last_name) as name,
             u.first_name, u.last_name,
             t.department_id, t.specialization,
             d.name as department_name,
             ts.is_primary
      FROM teachers t
      INNER JOIN teacher_subjects ts ON t.id = ts.teacher_id
      INNER JOIN users u ON t.user_id = u.id
      INNER JOIN departments d ON t.department_id = d.id
      WHERE ts.subject_id = ?
      AND ts.academic_year = ?
      AND t.is_active = TRUE
      ORDER BY ts.is_primary DESC, u.last_name, u.first_name
    `, [subjectId, academicYear]);
    
    res.json(teachers);
  } catch (error) {
    console.error('Get subject teachers error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch teachers' });
  }
}

// Get rooms suitable for a specific session type and department
async function getSuitableRooms(req, res) {
  try {
    const { sessionType, departmentId } = req.query;
    
    let roomQuery = `
      SELECT r.id, r.code, r.name, r.capacity, r.building, r.floor,
             r.department_id, d.name as department_name,
             COUNT(DISTINCT re.equipment_type_id) as equipment_count
      FROM rooms r
      INNER JOIN departments d ON r.department_id = d.id
      LEFT JOIN room_equipment re ON r.id = re.room_id AND re.is_functional = TRUE
      WHERE 1=1
    `;
    
    const params = [];
    
    // Filter by department if specified
    if (departmentId) {
      roomQuery += ' AND r.department_id = ?';
      params.push(departmentId);
    }
    
    roomQuery += `
      GROUP BY r.id, r.code, r.name, r.capacity, r.building, r.floor, r.department_id, d.name
      ORDER BY r.department_id = ? DESC, equipment_count DESC, r.capacity ASC
    `;
    params.push(departmentId || '');
    
    const rooms = await query(roomQuery, params);
    
    // Add computer count for labs
    for (const room of rooms) {
      const computerInfo = await query(`
        SELECT re.quantity
        FROM room_equipment re
        INNER JOIN equipment_types et ON re.equipment_type_id = et.id
        WHERE re.room_id = ? AND et.name = 'Ordinateurs'
      `, [room.id]);
      
      room.computer_count = computerInfo[0]?.quantity || 0;
      room.display_name = room.computer_count > 0 
        ? `${room.code} - ${room.name} (${room.capacity} places, ${room.computer_count} PCs)` 
        : `${room.code} - ${room.name} (${room.capacity} places)`;
    }
    
    res.json(rooms);
  } catch (error) {
    console.error('Get suitable rooms error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch rooms' });
  }
}

module.exports = {
  getStudentSchedule,
  getTeacherSchedule,
  getTodaySchedule,
  getStudentExams,
  getUserTasks,
  getRecentActivities,
  createProposal,
  getDepartmentProposals,
  approveProposal,
  rejectProposal,
  createSchedule,
  getConflicts,
  // Exam management
  createExam,
  updateExam,
  deleteExam,
  getCourseExams,
  getUpcomingExams,
  // NEW: Admin schedule management
  getAdminSessions,
  createScheduleSession,
  updateScheduleSession,
  deleteScheduleSession,
  getTimeSlots,
  getAvailableSlots,
  getEquipmentTypes,
  assignEquipmentToRoom,
  updateRoomEquipment,
  deleteRoomEquipment,
  getRoomEquipment,
  // NEW: Availability filtering and validation
  getAvailableTeachers,
  getAvailableRooms,
  getSubjects,
  getAllTeachers,
  validateSession,
  // NEW: Smart filtering endpoints
  getGroupSubjects,
  getSubjectTeachers,
  getSuitableRooms,
  // NEW: Auto-scheduler and template management
  generateAutoSchedule,
  listScheduleTemplates,
  getScheduleTemplate,
  updateScheduleTemplate,
  deleteScheduleTemplate,
  activateScheduleTemplate
};

/**
 * GET /api/schedules/admin/subjects
 * Get all subjects
 */
async function getSubjects(req, res) {
  try {
    const subjects = await query(`
      SELECT id, name, code, credits
      FROM subjects
      WHERE is_active = TRUE
      ORDER BY name
    `);
    
    res.json(subjects);
  } catch (error) {
    console.error('Get subjects error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch subjects' });
  }
}

/**
 * GET /api/schedules/admin/teachers
 * Get all teachers with their subjects
 */
async function getAllTeachers(req, res) {
  try {
    const teachers = await query(`
      SELECT 
        u.id as user_id,
        t.id as teacher_id,
        u.first_name,
        u.last_name,
        u.email,
        GROUP_CONCAT(DISTINCT s.name) as subjects
      FROM teachers t
      INNER JOIN users u ON t.user_id = u.id
      LEFT JOIN teacher_subjects ts ON t.id = ts.teacher_id
      LEFT JOIN subjects s ON ts.subject_id = s.id
      WHERE u.is_active = TRUE
      GROUP BY t.id, u.id, u.first_name, u.last_name, u.email
      ORDER BY u.last_name, u.first_name
    `);
    
    res.json(teachers.map(t => ({
      ...t,
      subjects: t.subjects ? t.subjects.split(',').map(name => ({ name })) : []
    })));
  } catch (error) {
    console.error('Get teachers error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch teachers' });
  }
}

/**
 * GET /api/schedules/admin/available-teachers
 * Get teachers available for a specific subject and time slot
 */
async function getAvailableTeachers(req, res) {
  try {
    const { subject_id, day_of_week, start_time, end_time } = req.query;
    
    if (!subject_id || !day_of_week || !start_time || !end_time) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'subject_id, day_of_week, start_time, and end_time are required' 
      });
    }

    // Get teachers who:
    // 1. Can teach this subject (from teacher_subjects)
    // 2. Are NOT already scheduled at this time
    const teachers = await query(`
      SELECT DISTINCT
        u.id as user_id,
        t.id as teacher_id,
        u.first_name,
        u.last_name,
        u.email,
        s.name as subject_name,
        ts.is_primary,
        CASE 
          WHEN EXISTS (
            SELECT 1 FROM schedule_sessions ss
            WHERE ss.teacher_id = u.id
            AND ss.day_of_week = ?
            AND ss.start_time < ?
            AND ss.end_time > ?
            AND ss.is_active = TRUE
          ) THEN FALSE
          ELSE TRUE
        END as is_available
      FROM teachers t
      INNER JOIN users u ON t.user_id = u.id
      INNER JOIN teacher_subjects ts ON t.id = ts.teacher_id
      INNER JOIN subjects s ON ts.subject_id = s.id
      WHERE ts.subject_id = ?
      AND u.is_active = TRUE
      ORDER BY 
        is_available DESC,
        ts.is_primary DESC,
        u.last_name, u.first_name
    `, [day_of_week, end_time, start_time, subject_id]);
    
    res.json(teachers);
  } catch (error) {
    console.error('Get available teachers error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch available teachers' });
  }
}

/**
 * GET /api/schedules/admin/available-rooms
 * Get rooms available for a specific session type and time slot
 */
async function getAvailableRooms(req, res) {
  try {
    const { session_type, day_of_week, start_time, end_time, group_id } = req.query;
    
    if (!session_type || !day_of_week || !start_time || !end_time) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'session_type, day_of_week, start_time, and end_time are required' 
      });
    }

    // Get group size if group_id provided
    let groupSize = 30; // default
    if (group_id) {
      const [groups] = await query(`SELECT student_count FROM groups_tbl WHERE id = ?`, [group_id]);
      if (groups && groups.student_count) {
        groupSize = groups.student_count;
      }
    }

    // Get rooms that:
    // 1. Have sufficient capacity
    // 2. Have required equipment for session type
    // 3. Are NOT already booked at this time
    const rooms = await query(`
      SELECT DISTINCT
        r.id,
        r.code,
        r.name,
        r.capacity,
        r.building,
        r.floor,
        rt.name as room_type,
        GROUP_CONCAT(DISTINCT et.name) as equipment,
        CASE 
          WHEN EXISTS (
            SELECT 1 FROM schedule_sessions ss
            WHERE ss.room_id = r.id
            AND ss.day_of_week = ?
            AND ss.start_time < ?
            AND ss.end_time > ?
            AND ss.is_active = TRUE
          ) THEN FALSE
          ELSE TRUE
        END as is_available,
        CASE 
          WHEN r.capacity >= ? THEN TRUE
          ELSE FALSE
        END as has_capacity
      FROM rooms r
      LEFT JOIN room_types rt ON r.room_type_id = rt.id
      LEFT JOIN room_equipment re ON r.id = re.room_id AND re.is_functional = TRUE
      LEFT JOIN equipment_types et ON re.equipment_type_id = et.id
      WHERE r.is_active = TRUE
      GROUP BY r.id, r.code, r.name, r.capacity, r.building, r.floor, rt.name
      HAVING is_available = TRUE AND has_capacity = TRUE
      ORDER BY r.capacity ASC
    `, [day_of_week, end_time, start_time, groupSize]);
    
    // Parse equipment into array
    const roomsWithEquipment = rooms.map(room => ({
      ...room,
      equipment: room.equipment ? room.equipment.split(',').map(name => ({ name })) : []
    }));

    res.json(roomsWithEquipment);
  } catch (error) {
    console.error('Get available rooms error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch available rooms' });
  }
}

/**
 * POST /api/schedules/admin/validate
 * Validate a session for conflicts
 */
async function validateSession(req, res) {
  try {
    const { teacher_id, room_id, group_id, day_of_week, start_time, end_time, session_id } = req.body;
    
    const conflicts = [];

    // 1. Check teacher double-booking
    const teacherConflicts = await query(`
      SELECT 
        ss.id,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        s.name as subject_name,
        g.name as group_name,
        ss.start_time,
        ss.end_time
      FROM schedule_sessions ss
      INNER JOIN users u ON ss.teacher_id = u.id
      INNER JOIN subjects s ON ss.subject_id = s.id
      INNER JOIN groups_tbl g ON ss.group_id = g.id
      WHERE ss.teacher_id = ?
      AND ss.day_of_week = ?
      AND ss.start_time < ?
      AND ss.end_time > ?
      AND ss.is_active = TRUE
      ${session_id ? 'AND ss.id != ?' : ''}
    `, session_id ? [teacher_id, day_of_week, end_time, start_time, session_id] : [teacher_id, day_of_week, end_time, start_time]);

    teacherConflicts.forEach(tc => {
      conflicts.push({
        type: 'teacher_conflict',
        message: `Conflit détecté: ${tc.teacher_name} enseigne déjà ${tc.subject_name} au ${tc.group_name} de ${tc.start_time?.substring(0, 5)} à ${tc.end_time?.substring(0, 5)} le ${['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][day_of_week]}`
      });
    });

    // 2. Check room double-booking
    if (room_id) {
      const roomConflicts = await query(`
        SELECT 
          ss.id,
          r.name as room_name,
          g.name as group_name,
          ss.start_time,
          ss.end_time
        FROM schedule_sessions ss
        INNER JOIN rooms r ON ss.room_id = r.id
        INNER JOIN groups_tbl g ON ss.group_id = g.id
        WHERE ss.room_id = ?
        AND ss.day_of_week = ?
        AND ss.start_time < ?
        AND ss.end_time > ?
        AND ss.is_active = TRUE
        ${session_id ? 'AND ss.id != ?' : ''}
      `, session_id ? [room_id, day_of_week, end_time, start_time, session_id] : [room_id, day_of_week, end_time, start_time]);

      roomConflicts.forEach(rc => {
        conflicts.push({
          type: 'room_conflict',
          message: `Conflit détecté: La salle ${rc.room_name} est déjà réservée pour ${rc.group_name} de ${rc.start_time?.substring(0, 5)} à ${rc.end_time?.substring(0, 5)}`
        });
      });
    }

    // 3. Check group double-booking
    const groupConflicts = await query(`
      SELECT 
        ss.id,
        g.name as group_name,
        s.name as subject_name,
        ss.start_time,
        ss.end_time
      FROM schedule_sessions ss
      INNER JOIN groups_tbl g ON ss.group_id = g.id
      INNER JOIN subjects s ON ss.subject_id = s.id
      WHERE ss.group_id = ?
      AND ss.day_of_week = ?
      AND ss.start_time < ?
      AND ss.end_time > ?
      AND ss.is_active = TRUE
      ${session_id ? 'AND ss.id != ?' : ''}
    `, session_id ? [group_id, day_of_week, end_time, start_time, session_id] : [group_id, day_of_week, end_time, start_time]);

    groupConflicts.forEach(gc => {
      conflicts.push({
        type: 'group_conflict',
        message: `Conflit détecté: ${gc.group_name} a déjà un cours de ${gc.subject_name} de ${gc.start_time?.substring(0, 5)} à ${gc.end_time?.substring(0, 5)}`
      });
    });

    res.json({
      valid: conflicts.length === 0,
      conflicts: conflicts
    });
  } catch (error) {
    console.error('Validation error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to validate session' });
  }
}

/**
 * AUTO-SCHEDULE GENERATOR ENDPOINTS
 */

const autoScheduler = require('./auto-scheduler');

/**
 * POST /api/schedules/admin/generate
 * Generate automatic schedule for a group
 */
async function generateAutoSchedule(req, res) {
  try {
    const { group_id, department_id, specialty_id, name, description } = req.body;

    if (!group_id) {
      return res.status(400).json({ error: 'BadRequest', message: 'group_id is required' });
    }

    const result = await autoScheduler.generateSchedule(group_id, {
      name,
      description,
      department_id,
      specialty_id,
      userId: req.user?.id
    });

    res.json({
      success: true,
      templateId: result.templateId,
      sessions: result.sessions,
      warnings: result.warnings,
      stats: result.stats
    });
  } catch (error) {
    console.error('Generate auto schedule error:', error);
    res.status(500).json({ error: 'InternalError', message: error.message });
  }
}

/**
 * GET /api/schedules/admin/templates
 * List all schedule templates with filters
 */
async function listScheduleTemplates(req, res) {
  try {
    const { department_id, specialty_id, group_id, status } = req.query;

    // Check if schedule_templates table exists
    const tableExists = await query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() 
      AND table_name = 'schedule_templates'
    `);

    if (tableExists[0].count === 0) {
      console.log('schedule_templates table does not exist yet');
      return res.json({ success: true, templates: [] });
    }

    let sql = `
      SELECT 
        st.*,
        d.name AS department_name,
        p.name AS specialty_name,
        g.name AS group_name,
        COALESCE(CONCAT(u.first_name, ' ', u.last_name), 'System') AS created_by_name,
        COUNT(DISTINCT ss.id) AS actual_sessions_count
      FROM schedule_templates st
      LEFT JOIN departments d ON st.department_id = d.id
      LEFT JOIN programs p ON st.specialty_id = p.id
      LEFT JOIN groups_tbl g ON st.group_id = g.id
      LEFT JOIN users u ON st.created_by = u.id
      LEFT JOIN schedule_sessions ss ON ss.template_id = st.id AND ss.is_active = TRUE
      WHERE 1=1
    `;

    const params = [];

    if (department_id) {
      sql += ` AND st.department_id = ?`;
      params.push(department_id);
    }

    if (specialty_id) {
      sql += ` AND st.specialty_id = ?`;
      params.push(specialty_id);
    }

    if (group_id) {
      sql += ` AND st.group_id = ?`;
      params.push(group_id);
    }

    if (status) {
      sql += ` AND st.status = ?`;
      params.push(status);
    }

    sql += ` GROUP BY st.id ORDER BY st.created_at DESC`;

    console.log('Executing listScheduleTemplates query:', sql);
    console.log('With params:', params);

    const templates = await query(sql, params);

    console.log(`Found ${templates.length} templates`);

    res.json({ success: true, templates: templates || [] });
  } catch (error) {
    console.error('List templates error:', error);
    console.error('Error stack:', error.stack);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to list templates',
      details: error.message 
    });
  }
}

/**
 * GET /api/schedules/admin/templates/:id
 * Get single template with sessions
 */
async function getScheduleTemplate(req, res) {
  try {
    const { id } = req.params;

    const templates = await query(`
      SELECT 
        st.*,
        d.name AS department_name,
        p.name AS specialty_name,
        g.name AS group_name,
        CONCAT(u.first_name, ' ', u.last_name) AS created_by_name
      FROM schedule_templates st
      LEFT JOIN departments d ON st.department_id = d.id
      LEFT JOIN programs p ON st.specialty_id = p.id
      LEFT JOIN groups_tbl g ON st.group_id = g.id
      LEFT JOIN users u ON st.created_by = u.id
      WHERE st.id = ?
    `, [id]);

    if (templates.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Template not found' });
    }

    const template = templates[0];

    // Get sessions for this template
    const sessions = await query(`
      SELECT 
        ss.*,
        c.name AS course_name,
        c.code AS course_code,
        CONCAT(t.first_name, ' ', t.last_name) AS teacher_name,
        r.name AS room_name,
        ts.name AS time_slot_name,
        ts.start_time,
        ts.end_time
      FROM schedule_sessions ss
      LEFT JOIN courses c ON ss.course_id = c.id
      LEFT JOIN teachers t ON ss.teacher_id = t.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      LEFT JOIN time_slots ts ON ss.time_slot_id = ts.id
      WHERE ss.template_id = ? AND ss.is_active = TRUE
      ORDER BY ss.day_of_week, ts.slot_order
    `, [id]);

    res.json({
      success: true,
      template,
      sessions
    });
  } catch (error) {
    console.error('Get template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get template' });
  }
}

/**
 * PUT /api/schedules/admin/templates/:id
 * Update template metadata
 */
async function updateScheduleTemplate(req, res) {
  try {
    const { id } = req.params;
    const { name, description, status, notes } = req.body;

    await query(`
      UPDATE schedule_templates 
      SET name = ?, description = ?, status = ?, notes = ?
      WHERE id = ?
    `, [name, description, status, notes, id]);

    res.json({ success: true, message: 'Template updated' });
  } catch (error) {
    console.error('Update template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update template' });
  }
}

/**
 * DELETE /api/schedules/admin/templates/:id
 * Delete template and all its sessions
 */
async function deleteScheduleTemplate(req, res) {
  try {
    const { id } = req.params;

    // Delete template (cascade will delete sessions)
    await query(`DELETE FROM schedule_templates WHERE id = ?`, [id]);

    res.json({ success: true, message: 'Template deleted' });
  } catch (error) {
    console.error('Delete template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to delete template' });
  }
}

/**
 * POST /api/schedules/admin/templates/:id/activate
 * Activate a template (set status to active)
 */
async function activateScheduleTemplate(req, res) {
  try {
    const { id } = req.params;

    await query(`
      UPDATE schedule_templates 
      SET status = 'active'
      WHERE id = ?
    `, [id]);

    res.json({ success: true, message: 'Template activated' });
  } catch (error) {
    console.error('Activate template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to activate template' });
  }
}


