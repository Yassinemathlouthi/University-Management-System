// Service Attendance - Controller
const { query, withTransaction } = require('./db');
const axios = require('axios');
const crypto = require('crypto');

const NOTIFICATIONS_WEBHOOK_URL = process.env.NOTIFICATIONS_WEBHOOK_URL || '';
const NOTIFICATIONS_SERVICE_URL = 'http://localhost:5013';

const parseRoles = (rolesHeader = '') =>
  rolesHeader
    .split(',')
    .map(role => role.trim())
    .filter(Boolean);

const isStaffOrAdmin = (rolesHeader = '') => {
  const roles = parseRoles(rolesHeader);
  return roles.includes('admin') || roles.includes('staff');
};

const hasTeacherRole = (rolesHeader = '') => parseRoles(rolesHeader).includes('teacher');

const notifyTeacherAbsence = async (payload) => {
  if (!NOTIFICATIONS_WEBHOOK_URL) {
    console.log('[Notifications] Teacher absence event', payload.status || 'pending');
    return;
  }

  try {
    await axios.post(NOTIFICATIONS_WEBHOOK_URL, payload, { timeout: 5000 });
  } catch (error) {
    console.warn('Failed to dispatch teacher absence notification:', error.message);
  }
};

// Get student attendance records with aggregates
async function getStudentAttendance(req, res) {
  try {
    const { studentId } = req.params;
    
    // First get the student's ID from users table (studentId param is user_id)
    const students = await query('SELECT id FROM students WHERE user_id = ?', [studentId]);
    if (students.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Student not found' });
    }
    const studentRecordId = students[0].id;
    
    // Get all attendance records with proper joins and excuse information
    const attendance = await query(`
      SELECT a.*, 
             a.session_date as date,
             sub.name as course_name,
             c.code as course_code,
             ss.start_time,
             ss.end_time,
             ae.id as excuse_id,
             ae.status as excuse_status,
             ae.reason as excuse_reason,
             ae.document_path as excuse_document,
             ae.reviewed_at as excuse_reviewed_at,
             ae.comments as excuse_comments
      FROM attendance a
      LEFT JOIN schedule_sessions ss ON a.session_id = ss.id
      LEFT JOIN courses c ON ss.course_id = c.id
      LEFT JOIN subjects sub ON c.subject_id = sub.id
      LEFT JOIN absence_excuses ae ON ae.student_id = ? 
        AND a.session_date BETWEEN ae.start_date AND ae.end_date
      WHERE a.student_id = ?
      ORDER BY a.session_date DESC
    `, [studentRecordId, studentRecordId]);

    // Calculate aggregates
    const totalRecords = attendance.length;
    const absences = attendance.filter(a => a.status === 'absent').length;
    const excused = attendance.filter(a => a.status === 'excused').length;
    const present = attendance.filter(a => a.status === 'present').length;
    const attendanceRate = totalRecords > 0 ? ((present + excused) / totalRecords * 100).toFixed(2) : 100;

    res.json({
      records: attendance,
      aggregates: {
        total: totalRecords,
        present,
        absent: absences,
        excused,
        attendanceRate: parseFloat(attendanceRate)
      }
    });
  } catch (error) {
    console.error('Get student attendance error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch attendance' });
  }
}

// Mark attendance (teacher/staff only)
async function markAttendance(req, res) {
  try {
    const { enrollmentId, scheduleId, date, status } = req.body;
    const recordedBy = req.headers['x-user-id'];
    
    if (!enrollmentId || !date || !status) {
      return res.status(400).json({ error: 'BadRequest', message: 'enrollmentId, date, and status are required' });
    }

    const id = require('crypto').randomUUID();
    
    await query(
      `INSERT INTO attendance (id, enrollment_id, schedule_id, date, status, recorded_by, recorded_at) 
       VALUES (?, ?, ?, ?, ?, ?, NOW())`,
      [id, enrollmentId, scheduleId, date, status, recordedBy]
    );

    const created = await query('SELECT * FROM attendance WHERE id = ?', [id]);
    
    // If marking as absent, check absence count for this course and send warnings
    if (status === 'absent') {
      try {
        // Get enrollment details with course and student info
        const [enrollment] = await query(`
          SELECT 
            e.student_id,
            e.course_id,
            s.user_id as student_user_id,
            c.code as course_code,
            sub.name as course_name
          FROM enrollments e
          INNER JOIN students s ON e.student_id = s.id
          INNER JOIN courses c ON e.course_id = c.id
          INNER JOIN subjects sub ON c.subject_id = sub.id
          WHERE e.id = ?
        `, [enrollmentId]);
        
        if (enrollment.length > 0) {
          const { student_user_id, course_id, course_code, course_name } = enrollment[0];
          
          // Count total absences for this student in this specific course
          const [absenceCount] = await query(`
            SELECT COUNT(*) as absence_count
            FROM attendance a
            INNER JOIN enrollments e ON a.enrollment_id = e.id
            WHERE e.student_id = ? AND e.course_id = ? AND a.status = 'absent'
          `, [enrollment[0].student_id, course_id]);
          
          const totalAbsences = absenceCount[0].absence_count;
          
          // Send warning at 3 absences
          if (totalAbsences === 3) {
            await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
              userId: student_user_id,
              type: 'attendance_warning',
              title: 'Alerte absence',
              body: `⚠️ Vous avez ${totalAbsences} absences dans ${course_name} (${course_code}). Une 4ème absence entraînera l'élimination de cette matière.`,
              meta: JSON.stringify({
                course_id,
                course_code,
                course_name,
                absence_count: totalAbsences,
                threshold: 4
              })
            }, { timeout: 3000 });
            console.log(`[Attendance] Warning notification sent to student ${student_user_id} - 3 absences in ${course_code}`);
          }
          
          // Send elimination alert at 4 absences
          if (totalAbsences === 4) {
            await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
              userId: student_user_id,
              type: 'attendance_elimination',
              title: 'ÉLIMINATION - 4 Absences',
              body: `🚨 ATTENTION: Vous avez atteint 4 absences dans ${course_name} (${course_code}). Vous êtes ÉLIMINÉ(E) de cette matière selon le règlement.`,
              meta: JSON.stringify({
                course_id,
                course_code,
                course_name,
                absence_count: totalAbsences,
                eliminated: true
              })
            }, { timeout: 3000 });
            console.log(`[Attendance] ELIMINATION alert sent to student ${student_user_id} - 4 absences in ${course_code}`);
          }
        }
      } catch (notifError) {
        console.warn('[Attendance] Failed to send absence notification:', notifError.message);
      }
    }
    
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Mark attendance error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to mark attendance' });
  }
}

// Submit absence excuse (student)
async function submitExcuse(req, res) {
  try {
    const { attendanceId, reason } = req.body;
    const studentId = req.headers['x-user-id'];
    const uploadedFile = req.file;
    
    if (!attendanceId || !reason) {
      return res.status(400).json({ error: 'BadRequest', message: 'attendanceId and reason are required' });
    }

    // Verify attendance belongs to student
    const attendance = await query(`
      SELECT a.*, s.id as student_db_id
      FROM attendance a 
      JOIN students s ON a.student_id = s.id
      WHERE a.id = ? AND s.user_id = ?
    `, [attendanceId, studentId]);

    if (attendance.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Attendance record not found or not authorized' });
    }

    const sessionDate = attendance[0].session_date;
    const studentDbId = attendance[0].student_db_id;
    const id = require('crypto').randomUUID();
    
    // Get document path if file was uploaded
    const documentPath = uploadedFile 
      ? `/uploads/excuse-documents/${uploadedFile.filename}`
      : null;
    
    // Insert excuse with date range (same day for single absence)
    await query(
      `INSERT INTO absence_excuses (id, student_id, start_date, end_date, reason, document_path, status, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW())`,
      [id, studentDbId, sessionDate, sessionDate, reason, documentPath]
    );

    const created = await query('SELECT * FROM absence_excuses WHERE id = ?', [id]);
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Submit excuse error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to submit excuse' });
  }
}

// Review excuse (staff/admin)
async function reviewExcuse(req, res) {
  try {
    const { id } = req.params;
    const { status, comments } = req.body;
    const reviewedBy = req.headers['x-user-id'];
    
    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'BadRequest', message: 'Status must be approved or rejected' });
    }

    await query(
      `UPDATE absence_excuses 
       SET status = ?, reviewed_by = ?, reviewed_at = NOW(), comments = ?
       WHERE id = ?`,
      [status, reviewedBy, comments, id]
    );

    // If approved, update attendance records in the date range to excused
    if (status === 'approved') {
      const excuse = await query('SELECT student_id, start_date, end_date FROM absence_excuses WHERE id = ?', [id]);
      if (excuse.length > 0) {
        await query(
          `UPDATE attendance 
           SET status = 'excused' 
           WHERE student_id = ? 
             AND session_date BETWEEN ? AND ? 
             AND status = 'absent'`,
          [excuse[0].student_id, excuse[0].start_date, excuse[0].end_date]
        );
      }
    }

    const updated = await query('SELECT * FROM absence_excuses WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Review excuse error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to review excuse' });
  }
}

// Get excuses for teacher's students
async function getTeacherExcuses(req, res) {
  try {
    const { teacherId } = req.params;
    
    // Get all excuses for students in teacher's courses
    const excuses = await query(`
      SELECT 
        ae.*,
        us.first_name,
        us.last_name,
        s.student_number,
        sub.name as course_name,
        c.code as course_code,
        rev.first_name as reviewer_first_name,
        rev.last_name as reviewer_last_name
      FROM absence_excuses ae
      JOIN students s ON ae.student_id = s.id
      JOIN users us ON s.user_id = us.id
      LEFT JOIN users rev ON ae.reviewed_by = rev.id
      JOIN enrollments e ON s.user_id = e.student_id AND e.status = 'active'
      JOIN courses c ON e.course_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN teachers t ON c.teacher_id = t.id
      WHERE t.user_id = ?
      ORDER BY ae.created_at DESC
    `, [teacherId]);
    
    res.json(excuses);
  } catch (error) {
    console.error('Get teacher excuses error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get excuses' });
  }
}

// Get excuses for a specific student
async function getStudentExcuses(req, res) {
  try {
    const { studentId } = req.params;
    
    // Get student record ID from user_id
    const students = await query('SELECT id FROM students WHERE user_id = ?', [studentId]);
    if (students.length === 0) {
      return res.json([]);
    }
    const studentRecordId = students[0].id;
    
    const excuses = await query(`
      SELECT 
        ae.*,
        u.first_name as reviewer_first_name,
        u.last_name as reviewer_last_name
      FROM absence_excuses ae
      LEFT JOIN users u ON ae.reviewed_by = u.id
      WHERE ae.student_id = ?
      ORDER BY ae.created_at DESC
    `, [studentRecordId]);
    
    res.json(excuses);
  } catch (error) {
    console.error('Get student excuses error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get excuses' });
  }
}

// Calculate elimination rules
async function calculateEliminationRules(req, res) {
  try {
    const { studentId } = req.params;
    
    // Get student record ID from user_id
    const students = await query('SELECT id FROM students WHERE user_id = ?', [studentId]);
    if (students.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Student not found' });
    }
    const studentRecordId = students[0].id;
    
    // Get attendance by course
    const courseAttendance = await query(`
      SELECT 
        c.id as course_id,
        sub.name as course_name,
        c.code as course_code,
        COUNT(*) as total_sessions,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absences,
        SUM(CASE WHEN a.status = 'excused' THEN 1 ELSE 0 END) as excused,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present
      FROM attendance a
      JOIN courses c ON a.course_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      WHERE a.student_id = ?
      GROUP BY c.id, sub.name, c.code
    `, [studentRecordId]);

    const results = courseAttendance.map(course => {
      const absenceRate = course.total_sessions > 0 
        ? (course.absences / course.total_sessions * 100) 
        : 0;
      
      let status = 'OK';
      let message = 'Assiduité correcte';
      
      if (absenceRate > 50) {
        status = 'ELIMINATED';
        message = 'Éliminé pour absentéisme (>50%)';
      } else if (absenceRate > 30) {
        status = 'AT_RISK';
        message = 'À risque d\'élimination (>30%)';
      }

      return {
        ...course,
        absenceRate: absenceRate.toFixed(2),
        status,
        message
      };
    });

    const eliminated = results.filter(r => r.status === 'ELIMINATED');
    const atRisk = results.filter(r => r.status === 'AT_RISK');

    res.json({
      courses: results,
      summary: {
        totalCourses: results.length,
        eliminated: eliminated.length,
        atRisk: atRisk.length,
        ok: results.length - eliminated.length - atRisk.length
      }
    });
  } catch (error) {
    console.error('Calculate elimination rules error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to calculate elimination rules' });
  }
}

const mapTeacherAbsence = (row) => ({
  id: row.id,
  teacher_id: row.teacher_id,
  teacherId: row.teacher_id,
  teacherName: row.teacher_name || null,
  teacherEmail: row.teacher_email || null,
  courseId: row.course_id || null,
  absenceDate: row.absence_date,
  absence_date: row.absence_date,
  endDate: row.end_date,
  end_date: row.end_date,
  reason: row.reason,
  isExcused: row.is_excused,
  attachmentUrl: row.attachment_url,
  attachment_url: row.attachment_url,
  status: row.status,
  reviewedAt: row.reviewed_at,
  reviewed_at: row.reviewed_at,
  reviewedBy: row.reviewed_by,
  reviewComments: row.review_comments,
  comments: row.comments,
  replacementTeacherId: row.replacement_teacher_id,
  createdAt: row.created_at,
  created_at: row.created_at,
  updatedAt: row.updated_at
});

const buildTeacherAbsenceSelect = (additionalWhere = '') => `
  SELECT
    ta.*,
    CONCAT(u.first_name, ' ', u.last_name) AS teacher_name,
    u.email AS teacher_email
  FROM teacher_absences ta
  LEFT JOIN users u ON u.id = ta.teacher_id
  ${additionalWhere}
`;

async function submitTeacherAbsence(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized', message: 'User ID not found in request context' });
    }

    if (!hasTeacherRole(req.headers['x-user-roles'])) {
      return res.status(403).json({ error: 'Forbidden', message: 'Seuls les enseignants peuvent déclarer une absence' });
    }

    // Get teacher ID from user ID
    const teacherRows = await query('SELECT id FROM teachers WHERE user_id = ?', [userId]);
    if (!teacherRows || teacherRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Enseignant non trouvé' });
    }
    const teacherId = teacherRows[0].id;

    const {
      absenceDate,
      endDate,
      courseId,
      reason,
      isExcused
    } = req.body || {};

    if (!absenceDate || !reason) {
      return res.status(400).json({
        error: 'BadRequest',
        message: 'absenceDate et reason sont obligatoires'
      });
    }

    const parsedDate = new Date(absenceDate);

    if (Number.isNaN(parsedDate.getTime())) {
      return res.status(400).json({ error: 'BadRequest', message: 'Date invalide' });
    }

    // Validate end date if provided
    let parsedEndDate = null;
    if (endDate) {
      parsedEndDate = new Date(endDate);
      if (Number.isNaN(parsedEndDate.getTime())) {
        return res.status(400).json({ error: 'BadRequest', message: 'Date de fin invalide' });
      }
      if (parsedEndDate < parsedDate) {
        return res.status(400).json({ error: 'BadRequest', message: 'La date de fin doit être après la date de début' });
      }
    }

    const normalizedReason = String(reason || '').trim();
    if (normalizedReason.length < 10) {
      return res.status(400).json({ error: 'BadRequest', message: 'Le motif doit contenir au moins 10 caractères' });
    }

    // Handle file upload
    let attachmentUrl = null;
    if (req.file) {
      // Generate URL path for the uploaded file
      attachmentUrl = `http://localhost:5012/uploads/teacher-absences/${req.file.filename}`;
    }

    const absenceId = crypto.randomUUID();
    let createdAbsence;

    await withTransaction(async (connection) => {
      await connection.execute(
        `INSERT INTO teacher_absences (
          id,
          teacher_id,
          course_id,
          absence_date,
          end_date,
          reason,
          is_excused,
          attachment_url,
          status,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())`,
        [
          absenceId,
          teacherId,
          courseId || null,
          parsedDate.toISOString().slice(0, 10),
          parsedEndDate ? parsedEndDate.toISOString().slice(0, 10) : null,
          normalizedReason,
          isExcused ? 1 : 0,
          attachmentUrl
        ]
      );

      const [rows] = await connection.execute(
        `${buildTeacherAbsenceSelect('WHERE ta.id = ?')}`,
        [absenceId]
      );
      createdAbsence = rows.length ? mapTeacherAbsence(rows[0]) : null;
    });

    if (!createdAbsence) {
      return res.status(500).json({ error: 'InternalError', message: 'Absence non créée' });
    }

    await notifyTeacherAbsence({
      type: 'teacher_absence_submitted',
      absenceId,
      teacherId,
      status: 'pending',
      startDate: createdAbsence.startDate,
      endDate: createdAbsence.endDate,
      submittedAt: createdAbsence.submittedAt
    });

    res.status(201).json(createdAbsence);
  } catch (error) {
    console.error('Submit teacher absence error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Impossible d\'enregistrer l\'absence' });
  }
}

async function getMyTeacherAbsences(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized', message: 'User ID not found in request context' });
    }

    if (!hasTeacherRole(req.headers['x-user-roles'])) {
      return res.status(403).json({ error: 'Forbidden', message: 'Seuls les enseignants peuvent consulter leurs absences' });
    }

    // Get teacher ID from user ID
    const teacherRows = await query('SELECT id FROM teachers WHERE user_id = ?', [userId]);
    if (!teacherRows || teacherRows.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Enseignant non trouvé' });
    }
    const teacherId = teacherRows[0].id;

    const rows = await query(
      `${buildTeacherAbsenceSelect('WHERE ta.teacher_id = ? ORDER BY ta.created_at DESC')}`,
      [teacherId]
    );

    res.json(rows.map(mapTeacherAbsence));
  } catch (error) {
    console.error('Get my teacher absences error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Impossible de récupérer les absences' });
  }
}

async function listTeacherAbsences(req, res) {
  try {
    if (!isStaffOrAdmin(req.headers['x-user-roles'])) {
      return res.status(403).json({ error: 'Forbidden', message: 'Seul le personnel autorisé peut consulter ces absences' });
    }

    const {
      status,
      teacherId,
      search,
      page = 1,
      pageSize = 20
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(pageSize, 10) || 20));
    const offset = (pageNumber - 1) * limit;

    const filters = [];
    const params = [];

    if (status) {
      filters.push('ta.status = ?');
      params.push(status);
    }

    if (teacherId) {
      filters.push('ta.teacher_id = ?');
      params.push(teacherId);
    }

    if (search) {
      filters.push('(u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ?)');
      const term = `%${search.trim()}%`;
      params.push(term, term, term);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';

    const filterParams = [...params];
    const rows = await query(
      `${buildTeacherAbsenceSelect(`${whereClause} ORDER BY ta.created_at DESC LIMIT ? OFFSET ?`)}`,
      [...params, limit, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total FROM teacher_absences ta LEFT JOIN users u ON u.id = ta.teacher_id ${whereClause}`,
      filterParams
    );

    res.json({
      data: rows.map(mapTeacherAbsence),
      pagination: {
        total: totals[0]?.total || 0,
        page: pageNumber,
        pageSize: limit
      }
    });
  } catch (error) {
    console.error('List teacher absences error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Impossible de récupérer les absences enseignants' });
  }
}

async function reviewTeacherAbsence(req, res) {
  try {
    if (!isStaffOrAdmin(req.headers['x-user-roles'])) {
      return res.status(403).json({ error: 'Forbidden', message: 'Seul le personnel autorisé peut traiter ces absences' });
    }

    const reviewerId = req.headers['x-user-id'];
    if (!reviewerId) {
      return res.status(401).json({ error: 'Unauthorized', message: 'User ID not found in request context' });
    }

    const { absenceId } = req.params;
    const { status, comments, replacement_teacher_id } = req.body || {};

    if (!['approved', 'rejected'].includes(status)) {
      return res.status(400).json({ error: 'BadRequest', message: 'Status doit être approved ou rejected' });
    }

    let updatedAbsence;

    await withTransaction(async (connection) => {
      const [currentRows] = await connection.execute(
        'SELECT status FROM teacher_absences WHERE id = ? FOR UPDATE',
        [absenceId]
      );

      if (!currentRows.length) {
        const notFoundError = new Error('Absence non trouvée');
        notFoundError.status = 404;
        throw notFoundError;
      }

      if (currentRows[0].status !== 'pending') {
        const processedError = new Error('Cette absence a déjà été traitée');
        processedError.status = 400;
        throw processedError;
      }

      await connection.execute(
        `UPDATE teacher_absences
         SET status = ?, review_comments = ?, reviewed_by = ?, reviewed_at = NOW(), 
             replacement_teacher_id = ?, updated_at = NOW()
         WHERE id = ?`,
        [status, comments ? String(comments).trim() : null, reviewerId, replacement_teacher_id || null, absenceId]
      );

      const [rows] = await connection.execute(
        `${buildTeacherAbsenceSelect('WHERE ta.id = ?')}`,
        [absenceId]
      );
      updatedAbsence = rows.length ? mapTeacherAbsence(rows[0]) : null;
    });

    if (!updatedAbsence) {
      return res.status(404).json({ error: 'NotFound', message: 'Absence non trouvée' });
    }

    await notifyTeacherAbsence({
      type: 'teacher_absence_reviewed',
      absenceId,
      status,
      reviewedAt: updatedAbsence.reviewedAt,
      reviewerId,
      teacherId: updatedAbsence.teacherId,
      replacementTeacherId: replacement_teacher_id
    });

    res.json(updatedAbsence);
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({ error: error.status === 404 ? 'NotFound' : 'BadRequest', message: error.message });
    }
    console.error('Review teacher absence error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Impossible de mettre à jour l\'absence' });
  }
}

// Bulk mark attendance for multiple students (teacher convenience endpoint)
async function bulkMarkAttendance(req, res) {
  try {
    const { courseId, scheduleId, date, attendanceRecords } = req.body;
    const recordedBy = req.headers['x-user-id'];
    
    if (!courseId || !date || !Array.isArray(attendanceRecords) || attendanceRecords.length === 0) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'courseId, date, and attendanceRecords array are required' 
      });
    }

    const results = {
      success: [],
      failed: [],
      warnings: []
    };

    // Process each attendance record
    for (const record of attendanceRecords) {
      try {
        const { enrollmentId, status } = record;
        
        if (!enrollmentId || !status) {
          results.failed.push({ enrollmentId, error: 'Missing enrollmentId or status' });
          continue;
        }

        const id = crypto.randomUUID();
        
        await query(
          `INSERT INTO attendance (id, enrollment_id, schedule_id, date, status, recorded_by, recorded_at) 
           VALUES (?, ?, ?, ?, ?, ?, NOW())`,
          [id, enrollmentId, scheduleId, date, status, recordedBy]
        );

        results.success.push({ enrollmentId, attendanceId: id, status });

        // Check for absence warnings/elimination (same logic as markAttendance)
        if (status === 'absent') {
          try {
            const [enrollment] = await query(`
              SELECT 
                e.student_id,
                e.course_id,
                s.user_id as student_user_id,
                c.code as course_code,
                sub.name as course_name
              FROM enrollments e
              INNER JOIN students s ON e.student_id = s.id
              INNER JOIN courses c ON e.course_id = c.id
              INNER JOIN subjects sub ON c.subject_id = sub.id
              WHERE e.id = ?
            `, [enrollmentId]);
            
            if (enrollment.length > 0) {
              const { student_user_id, course_id, course_code, course_name } = enrollment[0];
              
              const [absenceCount] = await query(`
                SELECT COUNT(*) as absence_count
                FROM attendance a
                INNER JOIN enrollments e ON a.enrollment_id = e.id
                WHERE e.student_id = ? AND e.course_id = ? AND a.status = 'absent'
              `, [enrollment[0].student_id, course_id]);
              
              const totalAbsences = absenceCount[0].absence_count;
              
              // Warning at 3 absences
              if (totalAbsences === 3) {
                await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
                  userId: student_user_id,
                  type: 'attendance_warning',
                  title: 'Alerte absence',
                  body: `⚠️ Vous avez ${totalAbsences} absences dans ${course_name} (${course_code}). Une 4ème absence entraînera l'élimination de cette matière.`,
                  meta: JSON.stringify({
                    course_id,
                    course_code,
                    course_name,
                    absence_count: totalAbsences,
                    threshold: 4
                  })
                }, { timeout: 3000 });
                
                results.warnings.push({
                  enrollmentId,
                  studentUserId: student_user_id,
                  absenceCount: totalAbsences,
                  message: `Warning sent - 3 absences in ${course_code}`
                });
              }
              
              // Elimination at 4 absences
              if (totalAbsences === 4) {
                await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
                  userId: student_user_id,
                  type: 'attendance_elimination',
                  title: 'ÉLIMINATION - 4 Absences',
                  body: `🚨 ATTENTION: Vous avez atteint 4 absences dans ${course_name} (${course_code}). Vous êtes ÉLIMINÉ(E) de cette matière selon le règlement.`,
                  meta: JSON.stringify({
                    course_id,
                    course_code,
                    course_name,
                    absence_count: totalAbsences,
                    eliminated: true
                  })
                }, { timeout: 3000 });
                
                results.warnings.push({
                  enrollmentId,
                  studentUserId: student_user_id,
                  absenceCount: totalAbsences,
                  message: `ELIMINATION alert sent - 4 absences in ${course_code}`
                });
              }
            }
          } catch (notifError) {
            console.warn('[Attendance] Notification failed during bulk marking:', notifError.message);
          }
        }
      } catch (error) {
        results.failed.push({ 
          enrollmentId: record.enrollmentId, 
          error: error.message 
        });
      }
    }

    res.status(201).json({
      success: true,
      message: `Bulk attendance marked: ${results.success.length} success, ${results.failed.length} failed`,
      results
    });
  } catch (error) {
    console.error('Bulk mark attendance error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to mark bulk attendance' });
  }
}

// ============================================
// SESSION-BASED ATTENDANCE (NEW SYSTEM)
// ============================================

// Get all students enrolled in a session's group
async function getSessionStudents(req, res) {
  try {
    const { sessionId } = req.params;
    
    // Get session details including group_id
    const sessions = await query(`
      SELECT ss.id, ss.group_id, ss.subject_id, ss.teacher_id,
             g.name as group_name, g.code as group_code,
             sub.name as subject_name, sub.code as subject_code
      FROM schedule_sessions ss
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      LEFT JOIN subjects sub ON ss.subject_id = sub.id
      WHERE ss.id = ?
    `, [sessionId]);
    
    if (sessions.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Session not found' });
    }
    
    const session = sessions[0];
    
    if (!session.group_id) {
      return res.json({ 
        session,
        students: [],
        message: 'No group assigned to this session'
      });
    }
    
    // Get all students in this group via group_students table
    const students = await query(`
      SELECT 
        s.id as student_id,
        s.user_id,
        s.student_number,
        u.first_name,
        u.last_name,
        u.email,
        gs.joined_at
      FROM group_students gs
      INNER JOIN students s ON gs.student_id = s.id
      INNER JOIN users u ON s.user_id = u.id
      WHERE gs.group_id = ?
      ORDER BY u.last_name, u.first_name
    `, [session.group_id]);
    
    res.json({
      session,
      students,
      totalStudents: students.length
    });
  } catch (error) {
    console.error('Get session students error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch session students' });
  }
}

// Get attendance records for a specific session and date
async function getSessionAttendance(req, res) {
  try {
    const { sessionId, date } = req.params;
    
    console.log('Getting attendance for session:', sessionId, 'date:', date);
    
    // Get all attendance records for this session on this date
    // Date comes as YYYY-MM-DD format, compare with DATE() function
    const attendance = await query(`
      SELECT 
        a.id,
        a.student_id,
        a.session_id,
        a.session_date,
        a.status,
        a.notes,
        a.recorded_by,
        a.recorded_at,
        s.student_number,
        u.first_name,
        u.last_name,
        u.email
      FROM attendance a
      INNER JOIN students s ON a.student_id = s.id
      INNER JOIN users u ON s.user_id = u.id
      WHERE a.session_id = ? 
        AND DATE(a.session_date) = DATE(?)
      ORDER BY u.last_name, u.first_name
    `, [sessionId, date]);
    
    console.log('Found attendance records:', attendance.length);
    if (attendance.length > 0) {
      console.log('Sample:', attendance[0].first_name, attendance[0].last_name, '-', attendance[0].status);
    }
    
    res.json(attendance);
  } catch (error) {
    console.error('Get session attendance error:', error);
    console.error('SQL Error details:', error.message);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch session attendance' });
  }
}

// Mark attendance for a session (can handle single or bulk)
async function markSessionAttendance(req, res) {
  try {
    const { sessionId, sessionDate, groupId, attendanceRecords } = req.body;
    const recordedBy = req.headers['x-user-id'];
    
    if (!sessionId || !sessionDate || !groupId || !Array.isArray(attendanceRecords) || attendanceRecords.length === 0) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'sessionId, sessionDate, groupId, and attendanceRecords array are required' 
      });
    }
    
    const results = {
      success: [],
      failed: [],
      updated: []
    };
    
    // Process each student's attendance
    for (const record of attendanceRecords) {
      try {
        const { studentId, status, notes } = record;
        
        if (!studentId || !status) {
          results.failed.push({ studentId, error: 'Missing studentId or status' });
          continue;
        }
        
        // Check if attendance already exists for this student/session/date
        const existing = await query(`
          SELECT id FROM attendance 
          WHERE student_id = ? AND session_id = ? AND session_date = ?
        `, [studentId, sessionId, sessionDate]);
        
        if (existing.length > 0) {
          // Update existing record
          await query(`
            UPDATE attendance 
            SET status = ?, notes = ?, recorded_by = ?, recorded_at = NOW()
            WHERE id = ?
          `, [status, notes || null, recordedBy, existing[0].id]);
          
          results.updated.push({ studentId, attendanceId: existing[0].id, status });
        } else {
          // Insert new record
          const id = crypto.randomUUID();
          
          await query(`
            INSERT INTO attendance (id, student_id, session_id, session_date, status, notes, recorded_by, recorded_at) 
            VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
          `, [id, studentId, sessionId, sessionDate, status, notes || null, recordedBy]);
          
          results.success.push({ studentId, attendanceId: id, status });
        }
      } catch (error) {
        console.error(`Error marking attendance for student ${record.studentId}:`, error);
        results.failed.push({ 
          studentId: record.studentId, 
          error: error.message 
        });
      }
    }
    
    res.status(201).json({
      success: true,
      message: `Session attendance marked: ${results.success.length} new, ${results.updated.length} updated, ${results.failed.length} failed`,
      results
    });
  } catch (error) {
    console.error('Mark session attendance error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to mark session attendance' });
  }
}

// Get teacher's sessions with attendance status for a specific week
async function getTeacherSessionsWithAttendance(req, res) {
  try {
    const { teacherId } = req.params;
    const { week, startDate, endDate } = req.query;
    
    if (!startDate || !endDate) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'startDate and endDate query parameters are required' 
      });
    }
    
    // Get all sessions for this teacher
    const sessions = await query(`
      SELECT 
        ss.id,
        ss.teacher_id,
        ss.subject_id,
        ss.group_id,
        ss.room_id,
        ss.day_of_week,
        ss.start_time,
        ss.end_time,
        ss.session_type,
        ss.week_type,
        sub.name as subject_name,
        sub.code as subject_code,
        g.name as group_name,
        g.code as group_code,
        r.name as room_name,
        r.code as room_code
      FROM schedule_sessions ss
      LEFT JOIN subjects sub ON ss.subject_id = sub.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      WHERE ss.teacher_id = ? AND ss.is_active = TRUE
      ORDER BY ss.day_of_week, ss.start_time
    `, [teacherId]);
    
    // For each session, check if attendance has been marked for dates in the week range
    const sessionsWithStatus = await Promise.all(
      sessions.map(async (session) => {
        // Calculate dates this session occurs in the given week
        const sessionDates = [];
        const start = new Date(startDate);
        const end = new Date(endDate);
        
        for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
          const dayOfWeek = d.getDay(); // 0=Sunday, 1=Monday, ...
          const sessionDay = session.day_of_week; // Your DB format (1=Monday, 7=Sunday?)
          
          // Adjust based on your day_of_week format
          if ((dayOfWeek === 0 && sessionDay === 7) || (dayOfWeek + 1 === sessionDay)) {
            sessionDates.push(new Date(d).toISOString().split('T')[0]);
          }
        }
        
        // Check attendance for each date
        const attendanceStatus = await Promise.all(
          sessionDates.map(async (date) => {
            const records = await query(`
              SELECT COUNT(*) as count
              FROM attendance
              WHERE session_id = ? AND session_date = ?
            `, [session.id, date]);
            
            return {
              date,
              marked: records[0].count > 0,
              count: records[0].count
            };
          })
        );
        
        return {
          ...session,
          attendanceStatus
        };
      })
    );
    
    res.json(sessionsWithStatus);
  } catch (error) {
    console.error('Get teacher sessions with attendance error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch teacher sessions' });
  }
}

/*module.exports = {
  getStudentAttendance,
  markAttendance,
  bulkMarkAttendance,
  submitExcuse,
  reviewExcuse,
  calculateEliminationRules,
  submitTeacherAbsence,
  getMyTeacherAbsences,
  listTeacherAbsences,
  reviewTeacherAbsence,
  // NEW SESSION-BASED FUNCTIONS
  getSessionStudents,
  getSessionAttendance,
  markSessionAttendance,
  getTeacherSessionsWithAttendance,
  getAdminAttendanceOverview
};*/

// Admin attendance overview with aggregated data
async function getAdminAttendanceOverview(req, res) {
  try {
    const {
      specialtyId,
      groupId,
      teacherId,
      startDate,
      endDate,
      page = 1,
      limit = 20
    } = req.query;

    const pageNumber = Math.max(1, parseInt(page, 10) || 1);
    const limitNumber = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const offset = (pageNumber - 1) * limitNumber;

    // Build WHERE conditions
    const conditions = [];
    const params = [];
    const countParams = [];

    // Date range filter
    if (startDate && endDate) {
      conditions.push('a.session_date BETWEEN ? AND ?');
      params.push(startDate, endDate);
      countParams.push(startDate, endDate);
    } else if (startDate) {
      conditions.push('a.session_date >= ?');
      params.push(startDate);
      countParams.push(startDate);
    } else if (endDate) {
      conditions.push('a.session_date <= ?');
      params.push(endDate);
      countParams.push(endDate);
    }

    // Group filter
    if (groupId) {
      conditions.push('ss.group_id = ?');
      params.push(groupId);
      countParams.push(groupId);
    }

    // Teacher filter
    if (teacherId) {
      conditions.push('ss.teacher_id = ?');
      params.push(teacherId);
      countParams.push(teacherId);
    }

    // Specialty filter (through group)
    if (specialtyId) {
      conditions.push('g.program_id = ?');
      params.push(specialtyId);
      countParams.push(specialtyId);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Main query - get unique sessions from attendance records
    const sessionsQuery = `
      SELECT 
        ss.id as session_id,
        a.session_date,
        ss.start_time,
        ss.end_time,
        ss.group_id,
        g.name as group_name,
        g.code as group_code,
        ss.teacher_id,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        ss.subject_id,
        sub.name as subject_name,
        sub.code as subject_code,
        (SELECT COUNT(*) FROM group_students WHERE group_id = ss.group_id) as total_students,
        COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_count,
        COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_count,
        'marked' as status
      FROM attendance a
      INNER JOIN schedule_sessions ss ON a.session_id = ss.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      LEFT JOIN users u ON ss.teacher_id = u.id
      LEFT JOIN subjects sub ON ss.subject_id = sub.id
      ${whereClause}
      GROUP BY ss.id, a.session_date, ss.start_time, ss.end_time, ss.group_id, 
               g.name, g.code, ss.teacher_id, u.first_name, u.last_name, 
               ss.subject_id, sub.name, sub.code
      ORDER BY a.session_date DESC, ss.start_time DESC
      LIMIT ? OFFSET ?
    `;

    params.push(limitNumber, offset);

    const sessions = await query(sessionsQuery, params);

    // Count total unique session-date combinations
    const countQuery = `
      SELECT COUNT(DISTINCT CONCAT(ss.id, '-', a.session_date)) as total
      FROM attendance a
      INNER JOIN schedule_sessions ss ON a.session_id = ss.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      ${whereClause}
    `;

    const countResult = await query(countQuery, countParams);
    const total = countResult[0]?.total || 0;

    // Calculate statistics from all marked sessions (not just current page)
    const statsQuery = `
      SELECT 
        COUNT(DISTINCT CONCAT(ss.id, '-', a.session_date)) as total_marked,
        SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as total_present,
        COUNT(*) as total_records
      FROM attendance a
      INNER JOIN schedule_sessions ss ON a.session_id = ss.id
      LEFT JOIN groups_tbl g ON ss.group_id = g.id
      ${whereClause}
    `;

    const statsResult = await query(statsQuery, countParams);
    const stats = statsResult[0] || { total_marked: 0, total_present: 0, total_records: 0 };

    const overallRate = stats.total_records > 0 ? (stats.total_present / stats.total_records * 100) : 0;

    res.json({
      sessions,
      total,
      statistics: {
        totalSessions: total,
        markedSessions: stats.total_marked || 0,
        pendingSessions: 0, // We only show marked sessions now
        overallRate
      }
    });
  } catch (error) {
    console.error('Get admin attendance overview error:', error);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to fetch attendance overview' 
    });
  }
}

module.exports = {
  getStudentAttendance,
  markAttendance,
  bulkMarkAttendance,
  submitExcuse,
  reviewExcuse,
  getTeacherExcuses,
  getStudentExcuses,
  calculateEliminationRules,
  submitTeacherAbsence,
  getMyTeacherAbsences,
  listTeacherAbsences,
  reviewTeacherAbsence,
  // NEW SESSION-BASED FUNCTIONS
  getSessionStudents,
  getSessionAttendance,
  markSessionAttendance,
  getTeacherSessionsWithAttendance,
  getAdminAttendanceOverview
};
