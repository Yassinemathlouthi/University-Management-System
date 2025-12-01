const { query } = require('./db');
const axios = require('axios');

const NOTIFICATIONS_SERVICE_URL = process.env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:5013';

// Get student's all grades
async function getStudentGrades(req, res) {
  try {
    const { studentId } = req.params; // This is actually user_id from frontend
    
    console.log('[Grades] Getting grades for user_id:', studentId);
    
    // First get student record ID from user_id
    const studentRows = await query('SELECT id FROM students WHERE user_id = ?', [studentId]);
    
    if (!studentRows || studentRows.length === 0) {
      console.log('[Grades] Student not found for user_id:', studentId);
      return res.json([]);
    }
    
    const studentRecordId = studentRows[0].id;
    console.log('[Grades] Found student record id:', studentRecordId);
    
    const grades = await query(`
      SELECT g.*, c.code as course_code, sub.name as course_name,
             e.id as enrollment_id, g.grade_type as assessment_type
      FROM grades g
      JOIN courses c ON g.course_id = c.id
      JOIN subjects sub ON c.subject_id = sub.id
      JOIN students st ON g.student_id = st.user_id
      LEFT JOIN enrollments e ON e.student_id = g.student_id AND e.course_id = g.course_id
      WHERE g.student_id = ?
      ORDER BY g.graded_at DESC
    `, [studentId]);
    
    console.log('[Grades] Returning', grades.length, 'grades');
    res.json(grades || []);
  } catch (error) {
    console.error('[Grades] Get student grades error:', error);
    res.json([]); // Return empty array instead of error for better UX
  }
}

// Get course grades
async function getCourseGrades(req, res) {
  try {
    const { courseId } = req.params;
    const grades = await query(`
      SELECT g.*, g.student_id,
             CONCAT(u.first_name, ' ', u.last_name) as student_name
      FROM grades g
      JOIN users u ON g.student_id = u.id
      WHERE g.course_id = ?
      ORDER BY u.last_name, g.graded_at DESC
    `, [courseId]);
    res.json(grades);
  } catch (error) {
    console.error('Get course grades error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch grades' });
  }
}

// Get enrollment grades (by student_id and course_id)
async function getEnrollmentGrades(req, res) {
  try {
    const { enrollmentId } = req.params;
    // Get enrollment details
    const enrollment = await query('SELECT student_id, course_id FROM enrollments WHERE id = ?', [enrollmentId]);
    if (enrollment.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Enrollment not found' });
    }
    const grades = await query('SELECT * FROM grades WHERE student_id = ? AND course_id = ? ORDER BY graded_at DESC', 
      [enrollment[0].student_id, enrollment[0].course_id]);
    res.json(grades);
  } catch (error) {
    console.error('Get enrollment grades error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch grades' });
  }
}

// Create grade
async function createGrade(req, res) {
  try {
    const { student_id, course_id, grade_type, score, max_score, weight, graded_by, comments } = req.body;
    const id = require('crypto').randomUUID();
    
    await query(
      `INSERT INTO grades (id, student_id, course_id, grade_type, score, max_score, weight, graded_by, comments) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, student_id, course_id, grade_type, score, max_score || 20, weight || 1, graded_by, comments]
    );
    
    const created = await query('SELECT * FROM grades WHERE id = ?', [id]);
    
    // Get course and student details for notification
    try {
      const [courseInfo] = await query(`
        SELECT c.code, s.name as subject_name
        FROM courses c
        JOIN subjects s ON c.subject_id = s.id
        WHERE c.id = ?
      `, [course_id]);
      
      const [studentInfo] = await query(`
        SELECT user_id FROM students WHERE id = ?
      `, [student_id]);
      
      if (courseInfo && studentInfo) {
        // Send notification to student
        await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
          userId: studentInfo.user_id,
          type: 'grade_posted',
          title: 'Nouvelle note disponible',
          body: `Note ${grade_type.toUpperCase()} pour ${courseInfo.subject_name}: ${score}/${max_score || 20}`,
          meta: JSON.stringify({
            grade_id: id,
            course_id,
            course_code: courseInfo.code,
            grade_type,
            score,
            max_score: max_score || 20
          })
        }, { timeout: 3000 });
        
        console.log(`[Grades] Notified student ${studentInfo.user_id} about new grade`);
      }
    } catch (notifError) {
      console.warn('[Grades] Failed to send notification:', notifError.message);
      // Don't fail the request if notification fails
    }
    
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Create grade error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create grade' });
  }
}

// Create bulk grades
async function createBulkGrades(req, res) {
  try {
    const { grades } = req.body;
    
    if (!Array.isArray(grades) || grades.length === 0) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'grades array is required and must not be empty' 
      });
    }
    
    const results = {
      success: true,
      created: 0,
      failed: 0,
      errors: [],
      grades: []
    };
    
    // Process each grade
    for (let i = 0; i < grades.length; i++) {
      const gradeData = grades[i];
      try {
        const { student_id, course_id, exam_id, grade_type, score, max_score, weight, graded_by } = gradeData;
        
        // Validate required fields
        if (!student_id || !course_id || score === undefined) {
          results.failed++;
          results.errors.push({
            index: i,
            student_id,
            error: 'Missing required fields: student_id, course_id, or score'
          });
          continue;
        }
        
        const id = require('crypto').randomUUID();
        
        await query(
          `INSERT INTO grades (id, student_id, course_id, exam_id, grade_type, score, max_score, weight, graded_by) 
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [id, student_id, course_id, exam_id || null, grade_type || 'Exam', score, max_score || 20, weight || 1, graded_by]
        );
        
        const created = await query('SELECT * FROM grades WHERE id = ?', [id]);
        results.created++;
        results.grades.push(created[0]);
        
        // Send notification asynchronously (don't wait)
        try {
          const [courseInfo] = await query(`
            SELECT c.code, s.name as subject_name
            FROM courses c
            JOIN subjects s ON c.subject_id = s.id
            WHERE c.id = ?
          `, [course_id]);
          
          if (courseInfo) {
            axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
              userId: student_id,
              type: 'grade_posted',
              title: 'Nouvelle note disponible',
              body: `Note pour ${courseInfo.subject_name}: ${score}/${max_score || 20}`,
              meta: JSON.stringify({
                grade_id: id,
                course_id,
                exam_id,
                score,
                max_score: max_score || 20
              })
            }, { timeout: 3000 }).catch(err => {
              console.warn('[Grades] Notification failed for student:', student_id, err.message);
            });
          }
        } catch (notifError) {
          // Don't fail on notification errors
          console.warn('[Grades] Notification error:', notifError.message);
        }
      } catch (error) {
        console.error(`Error creating grade at index ${i}:`, error);
        results.failed++;
        results.errors.push({
          index: i,
          student_id: gradeData.student_id,
          error: error.message
        });
      }
    }
    
    // Set appropriate status code
    const statusCode = results.failed === 0 ? 201 : (results.created > 0 ? 207 : 400);
    
    res.status(statusCode).json(results);
  } catch (error) {
    console.error('Create bulk grades error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create bulk grades' });
  }
}

// Update grade
async function updateGrade(req, res) {
  try {
    const { id } = req.params;
    const { score, comments } = req.body;
    
    await query('UPDATE grades SET score = ?, comments = ? WHERE id = ?', [score, comments, id]);
    const updated = await query('SELECT * FROM grades WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Update grade error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update grade' });
  }
}

// Delete grade
async function deleteGrade(req, res) {
  try {
    const { id } = req.params;
    await query('DELETE FROM grades WHERE id = ?', [id]);
    res.status(204).send();
  } catch (error) {
    console.error('Delete grade error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to delete grade' });
  }
}


async function getStudentGPA(req, res) {
  try {
    const { studentId } = req.params;
    const { levelId, academicYear } = req.query;

    const studentData = await query(`
      SELECT user_id FROM students WHERE id = ?
    `, [studentId]);

    if (studentData.length === 0) {
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Student not found' 
      });
    }

    const userId = studentData[0].user_id;

    let whereClause = 'WHERE e.student_id = ?';
    let params = [userId];

    if (levelId) {
      whereClause += ' AND s.level_id = ?';
      params.push(levelId);
    }

    if (academicYear) {
      whereClause += ' AND c.academic_year = ?';
      params.push(academicYear);
    }

    // Calculate weighted average of all grades
    const results = await query(`
      SELECT 
        COUNT(DISTINCT g.course_id) as total_courses,
        COUNT(g.id) as total_grades,
        AVG(g.score) as average_score,
        SUM(g.score * g.weight) / SUM(g.weight) as weighted_average,
        MIN(g.score) as min_score,
        MAX(g.score) as max_score
      FROM grades g
      INNER JOIN courses c ON c.id = g.course_id
      LEFT JOIN students s ON s.user_id = g.student_id
      ${whereClause.replace('e.student_id', 'g.student_id')}
    `, params);

    const gpaData = results[0];
    const weightedAvg = gpaData.weighted_average;
    const gpa = weightedAvg ? parseFloat(parseFloat(weightedAvg).toFixed(2)) : 0;
    const avgScore = gpaData.average_score;

    res.json({
      student_id: studentId,
      gpa: gpa,
      total_courses: gpaData.total_courses || 0,
      total_grades: gpaData.total_grades || 0,
      average_score: avgScore ? parseFloat(parseFloat(avgScore).toFixed(2)) : 0,
      min_score: gpaData.min_score || 0,
      max_score: gpaData.max_score || 0,
      level_id: levelId || null,
      academic_year: academicYear || null
    });
  } catch (error) {
    console.error('Get student GPA error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to calculate GPA' });
  }
}

/**
 * Get key subjects grades for a student
 * GET /api/grades/students/:studentId/key-subjects
 * Query params: ?programId=xxx (required - to know which subjects are key)
 */
async function getKeySubjectsGrades(req, res) {
  try {
    const { studentId } = req.params;
    const { programId } = req.query;

    if (!programId) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'programId query parameter is required' 
      });
    }

    // Get user_id for the student (enrollments use user_id)
    const studentData = await query(`
      SELECT user_id FROM students WHERE id = ?
    `, [studentId]);

    if (studentData.length === 0) {
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Student not found' 
      });
    }

    const userId = studentData[0].user_id;

    // Get program requirements (key subjects)
    const requirements = await query(`
      SELECT pr.subject_code, pr.minimum_grade, pr.weight, pr.is_mandatory
      FROM program_requirements pr
      WHERE pr.program_id = ?
      ORDER BY pr.weight DESC
    `, [programId]);

    if (requirements.length === 0) {
      return res.json({
        student_id: studentId,
        program_id: programId,
        key_subjects: [],
        all_requirements_met: true,
        message: 'No key subjects defined for this program'
      });
    }

    // Get student's grades for those subjects
    const subjectCodes = requirements.map(r => r.subject_code);
    const placeholders = subjectCodes.map(() => '?').join(',');

    const grades = await query(`
      SELECT 
        c.code as subject_code,
        c.name as subject_name,
        AVG(g.score) as average_grade,
        COUNT(g.id) as grade_count
      FROM grades g
      INNER JOIN courses c ON c.id = g.course_id
      WHERE g.student_id = ? AND c.code IN (${placeholders})
      GROUP BY c.id, c.code, c.name
    `, [userId, ...subjectCodes]);

    // Merge with requirements
    const keySubjects = requirements.map(req => {
      const grade = grades.find(g => g.subject_code === req.subject_code);
      const studentGrade = grade && grade.average_grade ? parseFloat(parseFloat(grade.average_grade).toFixed(2)) : null;
      const requirementMet = studentGrade !== null && studentGrade >= req.minimum_grade;

      return {
        subject_code: req.subject_code,
        subject_name: grade?.subject_name || null,
        minimum_required: req.minimum_grade,
        student_grade: studentGrade,
        weight: req.weight,
        is_mandatory: req.is_mandatory === 1,
        requirement_met: requirementMet,
        grade_count: grade?.grade_count || 0
      };
    });

    const allRequirementsMet = keySubjects
      .filter(s => s.is_mandatory)
      .every(s => s.requirement_met);

    res.json({
      student_id: studentId,
      program_id: programId,
      key_subjects: keySubjects,
      all_requirements_met: allRequirementsMet,
      total_key_subjects: keySubjects.length,
      subjects_passed: keySubjects.filter(s => s.requirement_met).length
    });
  } catch (error) {
    console.error('Get key subjects grades error:', error.message);
    console.error('Error stack:', error.stack);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch key subjects grades' });
  }
}

/**
 * Check if student is eligible for specialty request
 * POST /api/grades/students/:studentId/check-eligibility
 * Body: { programId: string, minimumGPA: number (default 10.0) }
 */
async function checkStudentEligibility(req, res) {
  try {
    const { studentId } = req.params;
    const { programId, minimumGPA = 10.0, levelId, academicYear } = req.body;

    if (!programId) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'programId is required in request body' 
      });
    }

    // Get user_id for the student (enrollments use user_id)
    const studentData = await query(`
      SELECT user_id FROM students WHERE id = ?\n    `, [studentId]);

    if (studentData.length === 0) {
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Student not found' 
      });
    }

    const userId = studentData[0].user_id;

    // Get GPA
    let gpaWhereClause = 'WHERE e.student_id = ?';
    const gpaParams = [userId];

    if (levelId) {
      gpaWhereClause += ' AND s.level_id = ?';
      gpaParams.push(levelId);
    }

    if (academicYear) {
      gpaWhereClause += ' AND c.academic_year = ?';
      gpaParams.push(academicYear);
    }

    const gpaResults = await query(`
      SELECT 
        SUM(g.score * g.weight) / SUM(g.weight) as weighted_average
      FROM grades g
      INNER JOIN courses c ON c.id = g.course_id
      LEFT JOIN students s ON s.user_id = g.student_id
      ${gpaWhereClause.replace('e.student_id', 'g.student_id')}
    `, gpaParams);

    const weightedAvg = gpaResults[0]?.weighted_average;
    const currentGPA = weightedAvg ? parseFloat(parseFloat(weightedAvg).toFixed(2)) : 0;
    const gpaEligible = currentGPA >= minimumGPA;

    // Check key subjects
    const requirements = await query(`
      SELECT pr.subject_code, pr.minimum_grade, pr.is_mandatory
      FROM program_requirements pr
      WHERE pr.program_id = ?
    `, [programId]);

    let keySubjectsEligible = true;
    let keySubjectsDetails = [];

    if (requirements.length > 0) {
      const subjectCodes = requirements.map(r => r.subject_code);
      const placeholders = subjectCodes.map(() => '?').join(',');

      const grades = await query(`
        SELECT 
          c.code as subject_code,
          AVG(g.score) as average_grade
        FROM grades g
        INNER JOIN courses c ON c.id = g.course_id
        WHERE g.student_id = ? AND c.code IN (${placeholders})
        GROUP BY c.id, c.code
      `, [userId, ...subjectCodes]);

      keySubjectsDetails = requirements.map(req => {
        const grade = grades.find(g => g.subject_code === req.subject_code);
        const studentGrade = grade && grade.average_grade ? parseFloat(parseFloat(grade.average_grade).toFixed(2)) : null;
        const requirementMet = studentGrade !== null && studentGrade >= req.minimum_grade;

        if (req.is_mandatory && !requirementMet) {
          keySubjectsEligible = false;
        }

        return {
          subject_code: req.subject_code,
          required_grade: req.minimum_grade,
          student_grade: studentGrade,
          is_mandatory: req.is_mandatory === 1,
          met: requirementMet
        };
      });
    }

    const eligible = gpaEligible && keySubjectsEligible;

    res.json({
      student_id: studentId,
      program_id: programId,
      eligible: eligible,
      current_gpa: currentGPA,
      minimum_gpa: minimumGPA,
      gpa_eligible: gpaEligible,
      key_subjects_eligible: keySubjectsEligible,
      key_subjects: keySubjectsDetails,
      reason: !eligible ? (
        !gpaEligible 
          ? `GPA insuffisant (${currentGPA} < ${minimumGPA})` 
          : 'Matières clés non validées'
      ) : null
    });
  } catch (error) {
    console.error('Check eligibility error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to check eligibility' });
  }
}

module.exports = {
  getStudentGrades,
  getCourseGrades,
  getEnrollmentGrades,
  createGrade,
  createBulkGrades,
  updateGrade,
  deleteGrade,
  // New endpoints
  getStudentGPA,
  getKeySubjectsGrades,
  checkStudentEligibility
};

