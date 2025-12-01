const { query } = require('./db');
const axios = require('axios');
const crypto = require('crypto');

const NOTIFICATIONS_SERVICE_URL = process.env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:5013';

/**
 * Create a new exam
 * POST /api/exams
 */
async function createExam(req, res) {
  try {
    const {
      course_id,
      group_id,
      exam_type,
      exam_date,
      exam_time,
      duration_minutes,
      room_id,
      max_score,
      weight,
      instructions
    } = req.body;

    if (!course_id || !exam_type || !exam_date) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'course_id, exam_type, and exam_date are required'
      });
    }

    const id = crypto.randomUUID();

    await query(
      `INSERT INTO exams (
        id, course_id, group_id, exam_type, exam_date, exam_time,
        duration_minutes, room_id, max_score, weight, instructions
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, course_id, group_id || null, exam_type, exam_date, exam_time || null,
        duration_minutes || 120, room_id || null, max_score || 20.00,
        weight || 1.00, instructions || null
      ]
    );

    const [created] = await query(
      `SELECT e.*, 
              c.code as course_code,
              s.name as subject_name,
              r.name as room_name
       FROM exams e
       JOIN courses c ON e.course_id = c.id
       JOIN subjects s ON c.subject_id = s.id
       LEFT JOIN rooms r ON e.room_id = r.id
       WHERE e.id = ?`,
      [id]
    );

    // Notify all enrolled students
    try {
      const students = await query(
        `SELECT DISTINCT st.user_id
         FROM enrollments e
         JOIN students st ON e.student_id = st.user_id
         WHERE e.course_id = ? AND e.status = 'active'`,
        [course_id]
      );

      const examDateTime = exam_time ? `${exam_date} à ${exam_time}` : exam_date;
      
      for (const student of students) {
        try {
          await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
            userId: student.user_id,
            type: 'exam_scheduled',
            title: `Nouvel examen: ${exam_type}`,
            body: `${exam_type} pour ${created.subject_name} - ${examDateTime}`,
            meta: JSON.stringify({
              exam_id: id,
              course_id,
              exam_date,
              exam_time,
              exam_type,
              room_name: created.room_name
            })
          }, { timeout: 3000 });
        } catch (err) {
          console.warn(`Failed to notify student ${student.user_id}:`, err.message);
        }
      }
      
      console.log(`[Exams] Notified ${students.length} students about exam ${id}`);
    } catch (notifError) {
      console.warn('[Exams] Failed to send notifications:', notifError.message);
    }

    res.status(201).json({
      success: true,
      message: 'Exam created successfully',
      exam: created
    });

  } catch (error) {
    console.error('[Exams] Create exam error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to create exam: ' + error.message
    });
  }
}

/**
 * Get exams for a teacher
 * GET /api/exams/teacher/:teacherId
 */
async function getTeacherExams(req, res) {
  try {
    const { teacherId } = req.params;
    const { upcoming, past, limit = 50 } = req.query;

    let whereClause = 'WHERE c.teacher_id = ?';
    const params = [teacherId];

    if (upcoming === 'true') {
      whereClause += ' AND e.exam_date >= CURDATE()';
    } else if (past === 'true') {
      whereClause += ' AND e.exam_date < CURDATE()';
    }

    const exams = await query(
      `SELECT e.*,
              c.code as course_code,
              s.name as subject_name,
              r.name as room_name,
              g.name as group_name,
              COUNT(DISTINCT CASE 
                WHEN e.group_id IS NOT NULL THEN 
                  CASE WHEN st.group_id = e.group_id THEN en.student_id END
                ELSE en.student_id 
              END) as student_count
       FROM exams e
       JOIN courses c ON e.course_id = c.id
       JOIN subjects s ON c.subject_id = s.id
       LEFT JOIN rooms r ON e.room_id = r.id
       LEFT JOIN groups_tbl g ON e.group_id = g.id
       LEFT JOIN enrollments en ON c.id = en.course_id AND en.status = 'active'
       LEFT JOIN students st ON en.student_id = st.user_id
       ${whereClause}
       GROUP BY e.id
       ORDER BY e.exam_date ASC, e.exam_time ASC
       LIMIT ?`,
      [...params, parseInt(limit)]
    );

    res.json(exams);

  } catch (error) {
    console.error('[Exams] Get teacher exams error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to fetch teacher exams'
    });
  }
}

/**
 * Get exams for a student
 * GET /api/exams/student/:studentId
 */
async function getStudentExams(req, res) {
  try {
    const { studentId } = req.params;
    const { upcoming, limit = 50 } = req.query;

    let whereClause = 'WHERE st.id = ?';
    const params = [studentId];

    if (upcoming === 'true') {
      whereClause += ' AND e.exam_date >= CURDATE()';
    }

    const exams = await query(
      `SELECT e.*,
              c.code as course_code,
              s.name as subject_name,
              r.name as room_name,
              CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
              g.score as my_score,
              g.graded_at
       FROM enrollments en
       JOIN students st ON en.student_id = st.user_id
       JOIN courses c ON en.course_id = c.id
       JOIN subjects s ON c.subject_id = s.id
       JOIN exams e ON c.id = e.course_id
       LEFT JOIN rooms r ON e.room_id = r.id
       LEFT JOIN teachers t ON c.teacher_id = t.id
       LEFT JOIN users u ON t.user_id = u.id
       LEFT JOIN grades g ON g.student_id = st.user_id AND g.course_id = c.id AND g.exam_id = e.id
       ${whereClause}
       AND en.status = 'active'
       ORDER BY e.exam_date ASC, e.exam_time ASC
       LIMIT ?`,
      [...params, parseInt(limit)]
    );

    res.json(exams);

  } catch (error) {
    console.error('[Exams] Get student exams error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to fetch student exams'
    });
  }
}

/**
 * Get upcoming exams for a student
 * GET /api/exams/upcoming/:studentId
 */
async function getUpcomingExams(req, res) {
  try {
    const { studentId } = req.params;
    const { days = 30 } = req.query;

    const exams = await query(
      `SELECT e.*,
              c.code as course_code,
              s.name as subject_name,
              r.name as room_name,
              CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
              DATEDIFF(e.exam_date, CURDATE()) as days_until
       FROM enrollments en
       JOIN students st ON en.student_id = st.user_id
       JOIN courses c ON en.course_id = c.id
       JOIN subjects s ON c.subject_id = s.id
       JOIN exams e ON c.id = e.course_id
       LEFT JOIN rooms r ON e.room_id = r.id
       LEFT JOIN teachers t ON c.teacher_id = t.id
       LEFT JOIN users u ON t.user_id = u.id
       WHERE st.id = ?
       AND en.status = 'active'
       AND e.exam_date BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL ? DAY)
       ORDER BY e.exam_date ASC, e.exam_time ASC`,
      [studentId, parseInt(days)]
    );

    res.json(exams);

  } catch (error) {
    console.error('[Exams] Get upcoming exams error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to fetch upcoming exams'
    });
  }
}

/**
 * Update an exam
 * PUT /api/exams/:id
 */
async function updateExam(req, res) {
  try {
    const { id } = req.params;
    const {
      exam_type,
      exam_date,
      exam_time,
      duration_minutes,
      room_id,
      max_score,
      weight,
      instructions
    } = req.body;

    // Check if exam exists
    const [existing] = await query('SELECT * FROM exams WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Exam not found'
      });
    }

    // Build update query dynamically
    const updates = [];
    const params = [];

    if (exam_type !== undefined) {
      updates.push('exam_type = ?');
      params.push(exam_type);
    }
    if (exam_date !== undefined) {
      updates.push('exam_date = ?');
      params.push(exam_date);
    }
    if (exam_time !== undefined) {
      updates.push('exam_time = ?');
      params.push(exam_time);
    }
    if (duration_minutes !== undefined) {
      updates.push('duration_minutes = ?');
      params.push(duration_minutes);
    }
    if (room_id !== undefined) {
      updates.push('room_id = ?');
      params.push(room_id);
    }
    if (max_score !== undefined) {
      updates.push('max_score = ?');
      params.push(max_score);
    }
    if (weight !== undefined) {
      updates.push('weight = ?');
      params.push(weight);
    }
    if (instructions !== undefined) {
      updates.push('instructions = ?');
      params.push(instructions);
    }

    if (updates.length === 0) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'No fields to update'
      });
    }

    params.push(id);
    await query(
      `UPDATE exams SET ${updates.join(', ')}, updated_at = NOW() WHERE id = ?`,
      params
    );

    const [updated] = await query(
      `SELECT e.*, 
              c.code as course_code,
              s.name as subject_name,
              r.name as room_name
       FROM exams e
       JOIN courses c ON e.course_id = c.id
       JOIN subjects s ON c.subject_id = s.id
       LEFT JOIN rooms r ON e.room_id = r.id
       WHERE e.id = ?`,
      [id]
    );

    res.json({
      success: true,
      message: 'Exam updated successfully',
      exam: updated
    });

  } catch (error) {
    console.error('[Exams] Update exam error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to update exam'
    });
  }
}

/**
 * Delete an exam
 * DELETE /api/exams/:id
 */
async function deleteExam(req, res) {
  try {
    const { id } = req.params;

    const [existing] = await query('SELECT * FROM exams WHERE id = ?', [id]);
    if (!existing) {
      return res.status(404).json({
        error: 'NotFound',
        message: 'Exam not found'
      });
    }

    await query('DELETE FROM exams WHERE id = ?', [id]);

    res.json({
      success: true,
      message: 'Exam deleted successfully'
    });

  } catch (error) {
    console.error('[Exams] Delete exam error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to delete exam'
    });
  }
}

/**
 * Check for exam conflicts
 * GET /api/exams/conflicts
 */
async function checkConflicts(req, res) {
  try {
    const { exam_date, exam_time, room_id, student_ids } = req.query;

    if (!exam_date || !exam_time) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'exam_date and exam_time are required'
      });
    }

    const conflicts = [];

    // Check room conflicts
    if (room_id) {
      const roomConflicts = await query(
        `SELECT e.*, c.code as course_code, s.name as subject_name
         FROM exams e
         JOIN courses c ON e.course_id = c.id
         JOIN subjects s ON c.subject_id = s.id
         WHERE e.room_id = ?
         AND e.exam_date = ?
         AND e.exam_time = ?`,
        [room_id, exam_date, exam_time]
      );

      if (roomConflicts.length > 0) {
        conflicts.push({
          type: 'room',
          message: 'Room is already booked for another exam',
          exams: roomConflicts
        });
      }
    }

    // Check student conflicts (if student_ids provided)
    if (student_ids) {
      const studentIdArray = student_ids.split(',');
      
      for (const studentId of studentIdArray) {
        const studentConflicts = await query(
          `SELECT e.*, s.name as subject_name
           FROM exams e
           JOIN courses c ON e.course_id = c.id
           JOIN subjects s ON c.subject_id = s.id
           JOIN enrollments en ON c.id = en.course_id
           JOIN students st ON en.student_id = st.user_id
           WHERE st.id = ?
           AND e.exam_date = ?
           AND e.exam_time = ?
           AND en.status = 'active'`,
          [studentId, exam_date, exam_time]
        );

        if (studentConflicts.length > 0) {
          conflicts.push({
            type: 'student',
            student_id: studentId,
            message: 'Student has another exam at the same time',
            exams: studentConflicts
          });
        }
      }
    }

    res.json({
      has_conflicts: conflicts.length > 0,
      conflicts
    });

  } catch (error) {
    console.error('[Exams] Check conflicts error:', error);
    res.status(500).json({
      error: 'InternalError',
      message: 'Failed to check conflicts'
    });
  }
}

module.exports = {
  createExam,
  getTeacherExams,
  getStudentExams,
  getUpcomingExams,
  updateExam,
  deleteExam,
  checkConflicts
};
