// Service Courses - Controller
const { query } = require('./db');

// Get all courses
async function getAllCourses(req, res) {
  try {
    const courses = await query(`
      SELECT c.*, 
             CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
             COUNT(DISTINCT e.student_id) as student_count
      FROM courses c
      LEFT JOIN users u ON c.teacher_id = u.id
      LEFT JOIN enrollments e ON c.id = e.course_id AND e.status = 'active'
      GROUP BY c.id
      ORDER BY c.code ASC
    `);
    res.json(courses);
  } catch (error) {
    console.error('Get all courses error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch courses' });
  }
}

// Get course by ID
async function getCourseById(req, res) {
  try {
    const { id } = req.params;
    const courses = await query(`
      SELECT c.*, 
             CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
             COUNT(DISTINCT e.student_id) as student_count
      FROM courses c
      LEFT JOIN users u ON c.teacher_id = u.id
      LEFT JOIN enrollments e ON c.id = e.course_id AND e.status = 'active'
      WHERE c.id = ?
      GROUP BY c.id
    `, [id]);
    
    if (courses.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Course not found' });
    }
    
    res.json(courses[0]);
  } catch (error) {
    console.error('Get course error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch course' });
  }
}

// Get teacher's courses
async function getTeacherCourses(req, res) {
  try {
    const { teacherId } = req.params;
    const courses = await query(`
      SELECT c.id, c.code, c.subject_id, c.teacher_id, c.semester, c.academic_year,
             c.created_at, c.updated_at,
             s.name as subject_name,
             s.code as subject_code,
             COUNT(DISTINCT e.student_id) as student_count,
             COUNT(DISTINCT g.id) as grades_count
      FROM courses c
      LEFT JOIN subjects s ON c.subject_id = s.id
      LEFT JOIN enrollments e ON c.id = e.course_id AND e.status = 'active'
      LEFT JOIN grades g ON g.student_id = e.student_id AND g.course_id = c.id
      WHERE c.teacher_id = ?
      GROUP BY c.id
      ORDER BY c.academic_year DESC, c.semester DESC, c.code ASC
    `, [teacherId]);
    
    res.json(courses);
  } catch (error) {
    console.error('Get teacher courses error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch teacher courses' });
  }
}

// Get teacher by user ID
async function getTeacherByUserId(req, res) {
  try {
    const { userId } = req.params;
    
    const teachers = await query(`
      SELECT t.*, 
             u.first_name, u.last_name, u.email,
             d.name as department_name, d.code as department_code
      FROM teachers t
      LEFT JOIN users u ON t.user_id = u.id
      LEFT JOIN departments d ON t.department_id = d.id
      WHERE t.user_id = ? AND t.is_active = TRUE
    `, [userId]);
    
    if (teachers.length === 0) {
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Teacher record not found. Please contact administrator.' 
      });
    }
    
    res.json(teachers[0]);
  } catch (error) {
    console.error('Get teacher by user ID error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch teacher' });
  }
}

// Get student's courses
async function getStudentCourses(req, res) {
  try {
    const { studentId } = req.params; // This is actually user_id from frontend
    
    console.log('[Courses] Getting courses for user_id:', studentId);
    
    // First get student record ID from user_id
    const studentRows = await query('SELECT id FROM students WHERE user_id = ?', [studentId]);
    
    if (!studentRows || studentRows.length === 0) {
      console.log('[Courses] Student not found for user_id:', studentId);
      return res.json([]);
    }
    
    const studentRecordId = studentRows[0].id;
    console.log('[Courses] Found student record id:', studentRecordId);
    
    // Get student's active groups
    const groupRows = await query(`
      SELECT group_id FROM group_students 
      WHERE student_id = ? AND is_active = TRUE
    `, [studentRecordId]);
    
    if (!groupRows || groupRows.length === 0) {
      console.log('[Courses] No active groups for student');
      return res.json([]);
    }
    
    const groupIds = groupRows.map(g => g.group_id);
    console.log('[Courses] Student belongs to groups:', groupIds);
    
    // Get courses from schedule_sessions (unique subjects = courses)
    const placeholders = groupIds.map(() => '?').join(',');
    const courses = await query(`
      SELECT 
        sub.id as id,
        sub.code as code,
        sub.name as name,
        sub.credits as credits,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        COUNT(DISTINCT ss.id) as session_count,
        SUM(TIME_TO_SEC(TIMEDIFF(ss.end_time, ss.start_time)) / 3600) as hours_per_week,
        'active' as enrollment_status
      FROM schedule_sessions ss
      JOIN subjects sub ON ss.subject_id = sub.id
      LEFT JOIN teachers t ON ss.teacher_id = t.id
      LEFT JOIN users u ON t.user_id = u.id
      WHERE ss.group_id IN (${placeholders}) AND ss.is_active = TRUE
      GROUP BY sub.id, sub.code, sub.name, sub.credits, u.first_name, u.last_name
      ORDER BY sub.code ASC
    `, groupIds);
    
    console.log('[Courses] Returning', courses.length, 'courses from schedule sessions');
    res.json(courses || []);
  } catch (error) {
    console.error('[Courses] Get student courses error:', error);
    res.json([]); // Return empty array instead of error for better UX
  }
}

// Create course (admin only)
async function createCourse(req, res) {
  try {
    const { code, name, description, credits, hours_per_week, teacher_id, semester, academic_year } = req.body;
    
    if (!code || !name) {
      return res.status(400).json({ error: 'BadRequest', message: 'Code and name are required' });
    }
    
    const id = require('crypto').randomUUID();
    
    await query(
      `INSERT INTO courses (id, code, name, description, credits, hours_per_week, teacher_id, semester, academic_year) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, code, name, description, credits || 3, hours_per_week || 3, teacher_id, semester, academic_year]
    );
    
    const created = await query('SELECT * FROM courses WHERE id = ?', [id]);
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Create course error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create course' });
  }
}

// Update course (admin only)
async function updateCourse(req, res) {
  try {
    const { id } = req.params;
    const { code, name, description, credits, hours_per_week, teacher_id, semester, academic_year } = req.body;
    
    await query(
      `UPDATE courses 
       SET code = ?, name = ?, description = ?, credits = ?, hours_per_week = ?, 
           teacher_id = ?, semester = ?, academic_year = ?, updated_at = NOW()
       WHERE id = ?`,
      [code, name, description, credits, hours_per_week, teacher_id, semester, academic_year, id]
    );
    
    const updated = await query('SELECT * FROM courses WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Update course error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update course' });
  }
}

// Delete course (admin only)
async function deleteCourse(req, res) {
  try {
    const { id } = req.params;
    await query('DELETE FROM courses WHERE id = ?', [id]);
    res.status(204).send();
  } catch (error) {
    console.error('Delete course error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to delete course' });
  }
}

// Get course students (enrolled students)
async function getCourseStudents(req, res) {
  try {
    const { courseId } = req.params;
    
    const students = await query(`
      SELECT 
        s.id as student_id,
        s.student_number,
        u.id as user_id,
        u.first_name,
        u.last_name,
        u.email,
        e.id as enrollment_id,
        e.enrollment_date,
        e.status as enrollment_status,
        g.name as group_name,
        AVG(gr.score * gr.weight / gr.max_score * 20) as average_grade,
        COUNT(DISTINCT a.id) as total_sessions,
        SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absences
      FROM enrollments e
      JOIN students s ON e.student_id = s.id
      JOIN users u ON s.user_id = u.id
      LEFT JOIN groups_tbl g ON s.group_id = g.id
      LEFT JOIN grades gr ON gr.student_id = s.id AND gr.course_id = e.course_id
      LEFT JOIN attendance a ON a.student_id = s.id AND a.course_id = e.course_id
      WHERE e.course_id = ? AND e.status = 'enrolled'
      GROUP BY s.id, s.student_number, u.id, u.first_name, u.last_name, u.email, 
               e.id, e.enrollment_date, e.status, g.name
      ORDER BY u.last_name, u.first_name
    `, [courseId]);
    
    res.json(students);
  } catch (error) {
    console.error('Get course students error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch course students' });
  }
}

// Get course sections
async function getCourseSections(req, res) {
  try {
    const { courseId } = req.params;
    
    const sections = await query(`
      SELECT 
        cs.*,
        g.name as group_name,
        g.code as group_code,
        r.name as room_name,
        r.code as room_code,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        COUNT(DISTINCT gs.student_id) as student_count
      FROM course_sections cs
      LEFT JOIN groups_tbl g ON cs.group_id = g.id
      LEFT JOIN rooms r ON cs.room_id = r.id
      LEFT JOIN teachers t ON cs.teacher_id = t.id
      LEFT JOIN users u ON t.user_id = u.id
      LEFT JOIN group_students gs ON g.id = gs.group_id
      WHERE cs.course_id = ?
      GROUP BY cs.id
      ORDER BY cs.section_number
    `, [courseId]);
    
    res.json(sections);
  } catch (error) {
    console.error('Get course sections error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch course sections' });
  }
}

module.exports = {
  getAllCourses,
  getCourseById,
  getTeacherCourses,
  getTeacherByUserId,
  getStudentCourses,
  createCourse,
  updateCourse,
  deleteCourse,
  getCourseStudents,
  getCourseSections
};

