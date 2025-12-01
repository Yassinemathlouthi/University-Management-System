const pool = require('./db');
const axios = require('axios');

// Get student's complete class information
async function getMyClass(req, res) {
  try {
    const { studentId } = req.params; // This is actually user.id from frontend

    // Step 1: Lookup student record from user_id
    const [studentRows] = await pool.execute(
      'SELECT id FROM students WHERE user_id = ?',
      [studentId]
    );

    if (studentRows.length === 0) {
      return res.json({
        hasGroup: false,
        message: "Aucun enregistrement étudiant trouvé."
      });
    }

    const actualStudentId = studentRows[0].id;

    // Step 2: Get student's group with all related information
    const query = `
      SELECT 
        gs.joined_at as assigned_at,
        gs.group_id,
        g.code as group_code,
        g.name as group_name,
        l.name as level_name,
        l.ordinal as level_ordinal,
        (SELECT COUNT(*) FROM group_students WHERE group_id = g.id) as student_count
      FROM group_students gs
      INNER JOIN groups_tbl g ON gs.group_id = g.id
      INNER JOIN levels l ON g.level_id = l.id
      WHERE gs.student_id = ?
    `;

    const [rows] = await pool.execute(query, [actualStudentId]);

    if (rows.length === 0) {
      return res.json({
        hasGroup: false,
        message: "Vous n'êtes pas encore assigné à un groupe."
      });
    }

    const classInfo = rows[0];

    // Get classmates
    const classmatesQuery = `
      SELECT 
        u.id,
        u.first_name as firstName,
        u.last_name as lastName,
        u.email,
        gs.joined_at as joinedAt
      FROM group_students gs
      INNER JOIN students s ON s.id = gs.student_id
      INNER JOIN users u ON u.id = s.user_id
      WHERE gs.group_id = ? AND gs.student_id != ?
      ORDER BY u.last_name, u.first_name
    `;

    const [classmates] = await pool.execute(classmatesQuery, [classInfo.group_id, actualStudentId]);

    res.json({
      hasGroup: true,
      group: {
        id: classInfo.group_id,
        code: classInfo.group_code,
        name: classInfo.group_name,
        level: classInfo.level_name,
        studentCount: classInfo.student_count
      },
      teacher: null, // Groups don't have assigned teachers in this system
      classmates,
      assignedAt: classInfo.assigned_at
    });

  } catch (error) {
    console.error('Error fetching student class info:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des informations de classe',
      message: error.message 
    });
  }
}

// Get student's dashboard data
async function getDashboard(req, res) {
  try {
    const { studentId } = req.params;

    // Get today's schedule - using schedule_sessions table
    const dayOfWeek = new Date().getDay(); // 0=Sunday, 1=Monday, etc.
    const adjustedDayOfWeek = dayOfWeek === 0 ? 7 : dayOfWeek; // Adjust Sunday from 0 to 7
    
    const scheduleQuery = `
      SELECT 
        ss.id,
        ss.day_of_week,
        ss.start_time,
        ss.end_time,
        sub.name as subject_name,
        sub.code as subject_code,
        r.code as room_code,
        r.name as room_name,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name
      FROM students s
      INNER JOIN group_students gs ON s.id = gs.student_id
      INNER JOIN schedule_sessions ss ON gs.group_id = ss.group_id
      INNER JOIN subjects sub ON ss.subject_id = sub.id
      LEFT JOIN rooms r ON ss.room_id = r.id
      LEFT JOIN users u ON ss.teacher_id = u.id
      WHERE s.user_id = ? AND ss.day_of_week = ? AND gs.is_active = 1 AND ss.is_active = 1
      ORDER BY ss.start_time
      LIMIT 1
    `;

    const [todaySchedule] = await pool.execute(scheduleQuery, [studentId, adjustedDayOfWeek]);

    // Get student record ID from user_id
    const [studentRecord] = await pool.execute('SELECT id FROM students WHERE user_id = ?', [studentId]);
    const studentRecordId = studentRecord[0]?.id;

    // Get recent grades (last 5)
    let recentGrades = [];
    if (studentRecordId) {
      const gradesQuery = `
        SELECT 
          g.score as grade_value,
          g.assessment_type as grade_type,
          g.graded_at as created_at,
          s.name as subject_name,
          s.code as subject_code,
          g.max_score
        FROM grades g
        INNER JOIN enrollments e ON g.enrollment_id = e.id
        INNER JOIN courses c ON e.course_id = c.id
        INNER JOIN subjects s ON c.subject_id = s.id
        WHERE e.student_id = ?
        ORDER BY g.graded_at DESC
        LIMIT 5
      `;

      [recentGrades] = await pool.execute(gradesQuery, [studentRecordId]);
    }

    // Get attendance rate
    let attendance = [{ total_sessions: 0, present_count: 0, absent_count: 0 }];
    if (studentRecordId) {
      const attendanceQuery = `
        SELECT 
          COUNT(*) as total_sessions,
          SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present_count,
          SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent_count
        FROM absences
        WHERE student_id = ?
      `;

      [attendance] = await pool.execute(attendanceQuery, [studentRecordId]);
    }

    // Get unread notifications count
    const notificationsQuery = `
      SELECT COUNT(*) as unread_count
      FROM notifications
      WHERE user_id = ? AND is_read = 0
    `;

    const [notifications] = await pool.execute(notificationsQuery, [studentId]);

    // Calculate attendance rate
    const attendanceRate = attendance[0].total_sessions > 0 
      ? Math.round((attendance[0].present_count / attendance[0].total_sessions) * 100)
      : 100;

    res.json({
      nextClass: todaySchedule[0] || null,
      recentGrades,
      attendance: {
        rate: attendanceRate,
        present: attendance[0].present_count,
        absent: attendance[0].absent_count,
        total: attendance[0].total_sessions
      },
      unreadNotifications: notifications[0].unread_count
    });

  } catch (error) {
    console.error('Error fetching dashboard data:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des données du tableau de bord',
      message: error.message 
    });
  }
}

// Get student's full schedule
async function getSchedule(req, res) {
  try {
    const { studentId } = req.params;

    const query = `
      SELECT 
        sch.id,
        sch.day_of_week,
        sch.start_time,
        sch.end_time,
        sub.name as subject_name,
        sub.code as subject_code,
        sub.ects_credits,
        r.code as room_code,
        r.name as room_name,
        r.capacity as room_capacity,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        u.email as teacher_email
      FROM group_students gs
      INNER JOIN schedules sch ON gs.group_id = sch.group_id
      INNER JOIN subjects sub ON sch.subject_id = sub.id
      INNER JOIN rooms r ON sch.room_id = r.id
      INNER JOIN users u ON sch.teacher_id = u.id
      WHERE gs.student_id = ?
      ORDER BY sch.day_of_week, sch.start_time
    `;

    const [schedule] = await pool.execute(query, [studentId]);

    // Organize by day
    const scheduleByDay = {
      1: [], // Monday
      2: [], // Tuesday
      3: [], // Wednesday
      4: [], // Thursday
      5: [], // Friday
      6: [], // Saturday
      0: []  // Sunday
    };

    schedule.forEach(session => {
      scheduleByDay[session.day_of_week].push(session);
    });

    res.json({
      schedule: scheduleByDay,
      total: schedule.length
    });

  } catch (error) {
    console.error('Error fetching student schedule:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération de l\'emploi du temps',
      message: error.message 
    });
  }
}

// Get student's grades summary
async function getGradesSummary(req, res) {
  try {
    const { studentId } = req.params;

    // Get all grades with subject details
    const gradesQuery = `
      SELECT 
        g.id,
        g.grade_value,
        g.grade_type,
        g.semester,
        g.created_at,
        sub.id as subject_id,
        sub.name as subject_name,
        sub.code as subject_code,
        sub.ects_credits
      FROM grades g
      INNER JOIN subjects sub ON g.subject_id = sub.id
      WHERE g.student_id = ?
      ORDER BY g.semester DESC, sub.name
    `;

    const [grades] = await pool.execute(gradesQuery, [studentId]);

    // Calculate statistics
    const totalGrades = grades.length;
    const average = totalGrades > 0 
      ? grades.reduce((sum, g) => sum + g.grade_value, 0) / totalGrades 
      : 0;
    
    const passedSubjects = [...new Set(grades.filter(g => g.grade_value >= 10).map(g => g.subject_id))];
    const creditsEarned = passedSubjects.reduce((sum, subjectId) => {
      const subject = grades.find(g => g.subject_id === subjectId);
      return sum + (subject?.ects_credits || 0);
    }, 0);

    // Group by semester
    const bySemester = grades.reduce((acc, grade) => {
      const sem = grade.semester || 'N/A';
      if (!acc[sem]) acc[sem] = [];
      acc[sem].push(grade);
      return acc;
    }, {});

    res.json({
      summary: {
        totalGrades,
        average: Math.round(average * 100) / 100,
        creditsEarned,
        passedSubjects: passedSubjects.length
      },
      grades,
      bySemester
    });

  } catch (error) {
    console.error('Error fetching grades summary:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des notes',
      message: error.message 
    });
  }
}

// Get student's absences summary
async function getAbsencesSummary(req, res) {
  try {
    const { studentId } = req.params;

    const query = `
      SELECT 
        a.id,
        a.date,
        a.status,
        a.justification,
        a.created_at,
        sub.name as subject_name,
        sub.code as subject_code,
        sch.start_time,
        sch.end_time
      FROM absences a
      INNER JOIN schedules sch ON a.schedule_id = sch.id
      INNER JOIN subjects sub ON sch.subject_id = sub.id
      WHERE a.student_id = ?
      ORDER BY a.date DESC
    `;

    const [absences] = await pool.execute(query, [studentId]);

    // Calculate statistics
    const total = absences.length;
    const absent = absences.filter(a => a.status === 'absent').length;
    const present = absences.filter(a => a.status === 'present').length;
    const late = absences.filter(a => a.status === 'late').length;
    const justified = absences.filter(a => a.justification).length;

    const attendanceRate = total > 0 ? Math.round((present / total) * 100) : 100;

    res.json({
      summary: {
        total,
        present,
        absent,
        late,
        justified,
        attendanceRate
      },
      absences
    });

  } catch (error) {
    console.error('Error fetching absences summary:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des absences',
      message: error.message 
    });
  }
}

// Get student profile
async function getProfile(req, res) {
  try {
    const { studentId } = req.params;

    const query = `
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.phone,
        u.address,
        u.date_of_birth,
        u.created_at,
        r.name as role_name
      FROM users u
      INNER JOIN user_roles ur ON u.id = ur.user_id
      INNER JOIN roles r ON ur.role_id = r.id
      WHERE u.id = ? AND r.code = 'etudiant'
    `;

    const [rows] = await pool.execute(query, [studentId]);

    if (rows.length === 0) {
      return res.status(404).json({ error: 'Étudiant non trouvé' });
    }

    res.json(rows[0]);

  } catch (error) {
    console.error('Error fetching student profile:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération du profil',
      message: error.message 
    });
  }
}

// Get student's academic profile (NEW - Phase 2)
async function getAcademicProfile(req, res) {
  try {
    const { studentId } = req.params; // This is user.id from frontend

    // Step 1: Lookup student record from user_id
    const [studentRows] = await pool.execute(
      'SELECT id, program_id FROM students WHERE user_id = ?',
      [studentId]
    );

    if (studentRows.length === 0) {
      // Return default profile if no student record found
      return res.json({
        year: 1,
        semester: 1,
        specialty: { code: 'N/A', name: 'Non assigné', isCommonYear: false },
        department: { code: 'N/A', name: 'Non assigné' },
        canChooseSpecialty: false,
        isInPFE: false,
        pfeStatus: 'none'
      });
    }

    const actualStudentId = studentRows[0].id;

    // Step 2: Check if student_academic_info table exists
    const [tableCheck] = await pool.execute(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() 
      AND table_name = 'student_academic_info'
    `);

    if (tableCheck[0].count === 0) {
      // Table doesn't exist - return basic profile from students table
      const [programRows] = await pool.execute(`
        SELECT p.code as program_code, p.name as program_name, d.code as dept_code, d.name as dept_name
        FROM programs p
        LEFT JOIN departments d ON p.department_id = d.id
        WHERE p.id = ?
      `, [studentRows[0].program_id]);

      const programInfo = programRows[0] || {};
      return res.json({
        year: 1,
        semester: 1,
        specialty: { 
          code: programInfo.program_code || 'N/A', 
          name: programInfo.program_name || 'Non assigné', 
          isCommonYear: false 
        },
        department: { 
          code: programInfo.dept_code || 'N/A', 
          name: programInfo.dept_name || 'Non assigné' 
        },
        canChooseSpecialty: false,
        isInPFE: false,
        pfeStatus: 'none'
      });
    }

    // Step 3: Query student_academic_info table (works with actual table structure)
    const query = `
      SELECT 
        sai.id,
        sai.student_id,
        sai.academic_year,
        sai.semester,
        sai.gpa,
        sai.status,
        s.program_id,
        p.code as program_code,
        p.name as program_name,
        d.id as department_id,
        d.code as department_code,
        d.name as department_name,
        l.name as level_name,
        l.ordinal as level_ordinal
      FROM student_academic_info sai
      INNER JOIN students s ON sai.student_id = s.id
      LEFT JOIN programs p ON s.program_id = p.id
      LEFT JOIN departments d ON p.department_id = d.id
      LEFT JOIN levels l ON s.level_id = l.id
      WHERE sai.student_id = ?
    `;

    const [rows] = await pool.execute(query, [actualStudentId]);

    if (rows.length === 0) {
      // No academic info - return defaults
      return res.json({
        year: 1,
        semester: 1,
        specialty: { code: 'N/A', name: 'Non assigné', isCommonYear: false },
        department: { code: 'N/A', name: 'Non assigné' },
        canChooseSpecialty: false,
        isInPFE: false,
        pfeStatus: 'none'
      });
    }

    const data = rows[0];
    res.json({
      year: data.level_ordinal || 1,
      semester: data.semester || 1,
      academicYear: data.academic_year,
      specialty: {
        id: data.program_id,
        code: data.program_code || 'N/A',
        name: data.program_name || 'Non assigné',
        isCommonYear: data.level_ordinal === 1
      },
      department: {
        id: data.department_id,
        code: data.department_code || 'N/A',
        name: data.department_name || 'Non assigné'
      },
      canChooseSpecialty: data.level_ordinal === 2,
      isInPFE: data.level_ordinal >= 4,
      averageGrade: data.gpa,
      pfeStatus: data.level_ordinal >= 5 ? 'in_progress' : 'none',
      status: data.status
    });

  } catch (error) {
    console.error('Error fetching academic profile:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération du profil académique',
      message: error.message 
    });
  }
}

// Get current semester information (NEW - Phase 2)
async function getCurrentSemester(req, res) {
  try {
    const { studentId } = req.params;

    // Get student's current year and semester
    const studentQuery = `
      SELECT current_academic_year, current_semester 
      FROM student_academic_info 
      WHERE student_id = ?
    `;

    const [studentRows] = await pool.execute(studentQuery, [studentId]);

    if (studentRows.length === 0) {
      return res.status(404).json({ error: 'Étudiant non trouvé' });
    }

    const { current_academic_year, current_semester } = studentRows[0];

    // Get semester details
    const semesterQuery = `
      SELECT 
        id,
        year_level,
        semester_number,
        is_active,
        has_pfe,
        start_month,
        end_month
      FROM academic_semesters
      WHERE year_level = ? AND semester_number = ?
    `;

    const [semesterRows] = await pool.execute(semesterQuery, [current_academic_year, current_semester]);

    if (semesterRows.length === 0) {
      return res.status(404).json({ error: 'Informations du semestre non trouvées' });
    }

    const semester = semesterRows[0];

    // Calculate semester dates for current academic year
    const currentYear = new Date().getFullYear();
    const startDate = new Date(currentYear, semester.start_month - 1, 1);
    const endDate = new Date(currentYear, semester.end_month, 0);

    res.json({
      semester: {
        id: semester.id,
        year: semester.year_level,
        number: semester.semester_number,
        label: `Année ${semester.year_level} - Semestre ${semester.semester_number}`,
        isActive: !!semester.is_active,
        isPFE: !!semester.has_pfe,
        startDate: startDate.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
        startMonth: semester.start_month,
        endMonth: semester.end_month
      }
    });

  } catch (error) {
    console.error('Error fetching current semester:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération du semestre actuel',
      message: error.message 
    });
  }
}

// Get student's PFE project (NEW - Phase 2)
async function getPFEProject(req, res) {
  try {
    const { studentId } = req.params;

    const query = `
      SELECT 
        pfe.id,
        pfe.title,
        pfe.description,
        pfe.status,
        pfe.company_name,
        pfe.company_supervisor,
        pfe.proposal_date,
        pfe.approval_date,
        pfe.submission_date,
        pfe.defense_date,
        pfe.defense_room,
        pfe.supervisor_grade,
        pfe.defense_grade,
        pfe.final_grade,
        pfe.proposal_document_path,
        pfe.final_report_path,
        pfe.created_at,
        s.code as specialty_code,
        s.name as specialty_name,
        CONCAT(u.first_name, ' ', u.last_name) as supervisor_name,
        u.email as supervisor_email
      FROM pfe_projects pfe
      INNER JOIN specialties s ON pfe.specialty_id = s.id COLLATE utf8mb4_general_ci
      LEFT JOIN users u ON pfe.supervisor_id = u.id COLLATE utf8mb4_general_ci
      WHERE pfe.student_id = ?
    `;

    const [rows] = await pool.execute(query, [studentId]);

    if (rows.length === 0) {
      return res.json({ 
        hasPFE: false,
        message: 'Aucun projet PFE trouvé'
      });
    }

    const pfe = rows[0];

    // Get jury members
    const juryQuery = `
      SELECT 
        j.id,
        j.role,
        j.grade,
        j.comments,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        u.email as teacher_email
      FROM pfe_defense_jury j
      INNER JOIN users u ON j.teacher_id = u.id
      WHERE j.pfe_id = ?
      ORDER BY 
        CASE j.role 
          WHEN 'president' THEN 1 
          WHEN 'supervisor' THEN 2 
          WHEN 'examiner' THEN 3 
        END
    `;

    const [juryMembers] = await pool.execute(juryQuery, [pfe.id]);

    res.json({
      hasPFE: true,
      pfe: {
        id: pfe.id,
        title: pfe.title,
        description: pfe.description,
        status: pfe.status,
        company: pfe.company_name,
        specialty: {
          code: pfe.specialty_code,
          name: pfe.specialty_name
        },
        supervisor: pfe.supervisor_name ? {
          name: pfe.supervisor_name,
          email: pfe.supervisor_email
        } : null,
        dates: {
          proposal: pfe.proposal_date,
          approval: pfe.approval_date,
          submission: pfe.submission_date,
          defense: pfe.defense_date
        },
        defense: {
          room: pfe.defense_room,
          date: pfe.defense_date,
          jury: juryMembers
        },
        grades: {
          supervisor: pfe.supervisor_grade,
          defense: pfe.defense_grade,
          final: pfe.final_grade
        },
        documents: {
          proposal: pfe.proposal_document_path,
          finalReport: pfe.final_report_path
        },
        createdAt: pfe.created_at
      }
    });

  } catch (error) {
    console.error('Error fetching PFE project:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération du projet PFE',
      message: error.message 
    });
  }
}

// Submit PFE proposal (NEW - Phase 2)
async function submitPFEProposal(req, res) {
  try {
    const { studentId } = req.params;
    const { title, description, companyName, proposedSupervisorId } = req.body;

    // Validate input
    if (!title || !description) {
      return res.status(400).json({ 
        error: 'Titre et description sont requis' 
      });
    }

    // Check if student already has a PFE
    const [existing] = await pool.execute(
      'SELECT id FROM pfe_projects WHERE student_id = ?',
      [studentId]
    );

    if (existing.length > 0) {
      return res.status(400).json({ 
        error: 'Vous avez déjà soumis un projet PFE' 
      });
    }

    // Get student's specialty
    const [studentInfo] = await pool.execute(
      'SELECT current_specialty_id FROM student_academic_info WHERE student_id = ?',
      [studentId]
    );

    if (studentInfo.length === 0) {
      return res.status(404).json({ error: 'Informations académiques non trouvées' });
    }

    // Insert PFE proposal
    const insertQuery = `
      INSERT INTO pfe_projects 
        (id, student_id, specialty_id, title, description, company_name, supervisor_id, status, proposal_date)
      VALUES 
        (UUID(), ?, ?, ?, ?, ?, ?, 'proposed', NOW())
    `;

    await pool.execute(insertQuery, [
      studentId,
      studentInfo[0].current_specialty_id,
      title,
      description,
      companyName || null,
      proposedSupervisorId || null
    ]);

    // Update student's PFE status
    await pool.execute(
      'UPDATE student_academic_info SET pfe_status = ?, is_in_pfe_period = TRUE WHERE student_id = ?',
      ['proposed', studentId]
    );

    res.json({ 
      success: true,
      message: 'Proposition de PFE soumise avec succès',
      status: 'proposed'
    });

  } catch (error) {
    console.error('Error submitting PFE proposal:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la soumission de la proposition PFE',
      message: error.message 
    });
  }
}

// Get grades by semester (NEW - Phase 2)
async function getGradesBySemester(req, res) {
  try {
    const { studentId, year, semester } = req.params;

    const query = `
      SELECT 
        g.id,
        g.score as grade_value,
        g.max_score,
        g.weight,
        g.assessment_type as grade_type,
        g.assessment_name,
        g.graded_at as created_at,
        g.comments,
        c.id as course_id,
        c.name as course_name,
        c.code as course_code,
        c.credits,
        c.semester,
        c.academic_year
      FROM grades g
      INNER JOIN enrollments e ON g.enrollment_id = e.id
      INNER JOIN courses c ON e.course_id = c.id
      WHERE e.student_id = ?
      ORDER BY c.name, g.graded_at DESC
    `;

    const [grades] = await pool.execute(query, [studentId]);

    // Filter by year/semester if subjects have been linked
    // For now, return all grades grouped by course
    const totalGrades = grades.length;
    const average = totalGrades > 0 
      ? grades.reduce((sum, g) => sum + parseFloat(g.grade_value), 0) / totalGrades 
      : 0;

    res.json({
      semester: {
        year: parseInt(year),
        number: parseInt(semester),
        label: `Année ${year} - Semestre ${semester}`
      },
      summary: {
        totalGrades,
        average: Math.round(average * 100) / 100,
        totalCourses: [...new Set(grades.map(g => g.course_id))].length
      },
      grades
    });

  } catch (error) {
    console.error('Error fetching grades by semester:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des notes par semestre',
      message: error.message 
    });
  }
}

// Get grades overview (all semesters) (NEW - Phase 2)
async function getGradesOverview(req, res) {
  try {
    const { studentId } = req.params;

    const query = `
      SELECT 
        c.semester,
        c.academic_year,
        AVG(g.score) as average,
        COUNT(DISTINCT c.id) as course_count,
        COUNT(DISTINCT CASE WHEN g.score >= 10 THEN c.id END) as passed_courses
      FROM grades g
      INNER JOIN enrollments e ON g.enrollment_id = e.id
      INNER JOIN courses c ON e.course_id = c.id
      WHERE e.student_id = ?
      GROUP BY c.semester, c.academic_year
      ORDER BY c.academic_year, c.semester
    `;

    const [semesters] = await pool.execute(query, [studentId]);

    // Calculate overall average
    const overallAverage = semesters.length > 0
      ? semesters.reduce((sum, s) => sum + parseFloat(s.average), 0) / semesters.length
      : 0;

    res.json({
      overallAverage: Math.round(overallAverage * 100) / 100,
      semesters: semesters.map(s => ({
        semester: s.semester,
        academicYear: s.academic_year,
        label: `${s.academic_year} - ${s.semester}`,
        average: Math.round(parseFloat(s.average) * 100) / 100,
        courseCount: s.course_count,
        passedCourses: s.passed_courses
      }))
    });

  } catch (error) {
    console.error('Error fetching grades overview:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération de l\'aperçu des notes',
      message: error.message 
    });
  }
}

// Get student's teachers by subject (for "My Class" page)
async function getSubjectTeachers(req, res) {
  try {
    const { studentId } = req.params; // This is user.id from frontend

    // Step 1: Lookup student record from user_id
    const [studentRows] = await pool.execute(
      'SELECT id FROM students WHERE user_id = ?',
      [studentId]
    );

    if (studentRows.length === 0) {
      // Return empty subjects array if no student record found
      return res.json({ subjects: [] });
    }

    const actualStudentId = studentRows[0].id;

    // Step 2: Check if schedules table exists
    const [tableCheck] = await pool.execute(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() 
      AND table_name = 'schedules'
    `);

    if (tableCheck[0].count === 0) {
      // Schedules table doesn't exist - return empty array
      return res.json({ subjects: [] });
    }

    // Step 3: Query subjects and teachers
    const query = `
      SELECT DISTINCT
        sub.id as subject_id,
        sub.code as subject_code,
        sub.name as subject_name,
        sub.credits,
        c.semester,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        u.email as teacher_email,
        u.id as teacher_user_id,
        tp.expertise as teacher_specialization,
        tp.office_location,
        tp.office_hours
      FROM group_students gs
      INNER JOIN groups_tbl g ON gs.group_id = g.id
      INNER JOIN schedules sch ON sch.group_id = g.id
      INNER JOIN courses c ON sch.course_id = c.id
      INNER JOIN subjects sub ON c.subject_id = sub.id
      INNER JOIN users u ON c.teacher_id = u.id
      LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
      WHERE gs.student_id = ?
      ORDER BY c.semester, sub.code
    `;

    const [subjects] = await pool.execute(query, [actualStudentId]);

    res.json({
      success: true,
      subjects,
      count: subjects.length
    });

  } catch (error) {
    console.error('Error fetching subject teachers:', error);
    // Return empty array instead of error for better UX
    res.json({ 
      subjects: [],
      count: 0,
      message: 'Aucun enseignant trouvé pour le moment.'
    });
  }
}

module.exports = {
  getMyClass,
  getDashboard,
  getSchedule,
  getGradesSummary,
  getAbsencesSummary,
  getProfile,
  // Phase 2: New academic endpoints
  getAcademicProfile,
  getCurrentSemester,
  getPFEProject,
  submitPFEProposal,
  getGradesBySemester,
  getGradesOverview,
  // Specialty progression endpoints
  assignSpecialty,
  getStudentProgression,
  getProgressionHistory,
  checkProgressionStatus,
  bulkAssignSpecialties,
  // New specialty table endpoints
  getBySpecialty,
  getSpecialtyInfo,
  moveToSpecialty,
  // Class system endpoints
  getSubjectTeachers
};

/**
 * Assign specialty to student
 * POST /api/students/:id/assign-specialty
 */
async function assignSpecialty(req, res) {
  try {
    const { id: studentId } = req.params;
    const { programId, assignedBy, notes } = req.body;

    if (!programId) {
      return res.status(400).json({ error: 'ValidationError', message: 'Program ID is required' });
    }

    const connection = await pool.getConnection();
    try {
      await connection.beginTransaction();

      // Update student's program
      await connection.execute(
        `UPDATE students SET 
          program_id = ?,
          specialty_request_status = 'assigned',
          specialty_assigned_date = NOW(),
          updated_at = NOW()
        WHERE id = ?`,
        [programId, studentId]
      );

      // Log to history
      await connection.execute(
        `INSERT INTO student_program_history 
          (id, student_id, program_id, change_type, change_date, changed_by, notes, created_at)
        VALUES (UUID(), ?, ?, 'assignment', NOW(), ?, ?, NOW())`,
        [studentId, programId, assignedBy || null, notes || null]
      );

      await connection.commit();

      res.json({
        success: true,
        message: 'Specialty assigned successfully',
        student_id: studentId,
        program_id: programId
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Assign specialty error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to assign specialty' });
  }
}

/**
 * Get student progression details
 * GET /api/students/:id/progression
 */
async function getStudentProgression(req, res) {
  try {
    const { id: studentId } = req.params;

    const [students] = await pool.execute(
      `SELECT 
        s.id,
        s.enrollment_no,
        s.program_id,
        s.level_id,
        s.specialty_request_status,
        s.specialty_assigned_date,
        p.name as program_name,
        p.code as program_code,
        p.is_tronc_commun,
        l.name as level_name,
        l.ordinal as level_ordinal
      FROM students s
      LEFT JOIN programs p ON s.program_id = p.id
      LEFT JOIN levels l ON s.level_id = l.id
      WHERE s.id = ?`,
      [studentId]
    );

    if (students.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Student not found' });
    }

    const student = students[0];

    // Get current specialty request if any
    const [requests] = await pool.execute(
      `SELECT 
        sr.id,
        sr.status,
        sr.current_gpa,
        sr.created_at,
        sr.updated_at,
        pp.name as preferred_program,
        ap.name as alternate_program
      FROM specialty_requests sr
      LEFT JOIN programs pp ON sr.preferred_program_id = pp.id
      LEFT JOIN programs ap ON sr.alternate_program_id = ap.id
      WHERE sr.student_id = ? AND sr.academic_year = '2024-2025'
      ORDER BY sr.created_at DESC
      LIMIT 1`,
      [studentId]
    );

    res.json({
      student: {
        id: student.id,
        enrollment_no: student.enrollment_no,
        current_program: {
          id: student.program_id,
          name: student.program_name,
          code: student.program_code,
          is_tronc_commun: student.is_tronc_commun === 1
        },
        current_level: {
          id: student.level_id,
          name: student.level_name,
          ordinal: student.level_ordinal
        },
        specialty_status: student.specialty_request_status,
        specialty_assigned_date: student.specialty_assigned_date
      },
      current_request: requests.length > 0 ? requests[0] : null
    });
  } catch (error) {
    console.error('Get progression error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get progression' });
  }
}

/**
 * Get student progression history
 * GET /api/students/:id/progression/history
 */
async function getProgressionHistory(req, res) {
  try {
    const { id: studentId } = req.params;

    const [history] = await pool.execute(
      `SELECT 
        sph.id,
        sph.change_type,
        sph.change_date,
        sph.notes,
        p.name as program_name,
        p.code as program_code,
        u.first_name as changed_by_first_name,
        u.last_name as changed_by_last_name
      FROM student_program_history sph
      LEFT JOIN programs p ON sph.program_id = p.id
      LEFT JOIN users u ON sph.changed_by = u.id
      WHERE sph.student_id = ?
      ORDER BY sph.change_date DESC`,
      [studentId]
    );

    res.json({
      student_id: studentId,
      history: history,
      total: history.length
    });
  } catch (error) {
    console.error('Get history error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get history' });
  }
}

/**
 * Check student progression status
 * GET /api/students/:id/progression/status
 */
async function checkProgressionStatus(req, res) {
  try {
    const { id: studentId } = req.params;

    const [students] = await pool.execute(
      `SELECT 
        s.specialty_request_status,
        s.specialty_assigned_date,
        p.is_tronc_commun,
        p.name as program_name
      FROM students s
      LEFT JOIN programs p ON s.program_id = p.id
      WHERE s.id = ?`,
      [studentId]
    );

    if (students.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Student not found' });
    }

    const student = students[0];
    const inTroncCommun = student.is_tronc_commun === 1;
    const canRequestSpecialty = inTroncCommun && (!student.specialty_request_status || student.specialty_request_status === 'none');

    res.json({
      student_id: studentId,
      in_tronc_commun: inTroncCommun,
      current_program: student.program_name,
      request_status: student.specialty_request_status || 'none',
      can_request_specialty: canRequestSpecialty,
      specialty_assigned: student.specialty_assigned_date !== null,
      assigned_date: student.specialty_assigned_date
    });
  } catch (error) {
    console.error('Check status error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to check status' });
  }
}

/**
 * Bulk assign specialties to multiple students
 * POST /api/students/bulk-assign-specialties
 */
async function bulkAssignSpecialties(req, res) {
  try {
    const { assignments, assignedBy } = req.body;

    if (!assignments || !Array.isArray(assignments) || assignments.length === 0) {
      return res.status(400).json({ error: 'ValidationError', message: 'Assignments array is required' });
    }

    const connection = await pool.getConnection();
    const results = [];
    const errors = [];

    try {
      await connection.beginTransaction();

      for (const assignment of assignments) {
        const { studentId, programId, notes } = assignment;

        try {
          // Update student
          await connection.execute(
            `UPDATE students SET 
              program_id = ?,
              specialty_request_status = 'assigned',
              specialty_assigned_date = NOW(),
              updated_at = NOW()
            WHERE id = ?`,
            [programId, studentId]
          );

          // Log to history
          await connection.execute(
            `INSERT INTO student_program_history 
              (id, student_id, program_id, change_type, change_date, changed_by, notes, created_at)
            VALUES (UUID(), ?, ?, 'assignment', NOW(), ?, ?, NOW())`,
            [studentId, programId, assignedBy || null, notes || null]
          );

          results.push({ studentId, programId, success: true });
        } catch (err) {
          errors.push({ studentId, programId, error: err.message });
        }
      }

      await connection.commit();

      res.json({
        success: true,
        total: assignments.length,
        successful: results.length,
        failed: errors.length,
        results,
        errors
      });
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  } catch (error) {
    console.error('Bulk assign error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to bulk assign specialties' });
  }
}

/**
 * Get students by specialty
 * GET /api/students/specialty/:specialtyCode
 */
async function getBySpecialty(req, res) {
  try {
    const { specialtyCode } = req.params;
    const { limit = 50, offset = 0, status = 'active' } = req.query;

    // Map specialty code to table name
    const specialtyTableMap = {
      'DSI': 'dsi_students',
      'RSI': 'rsi_students',
      'EI': 'ei_students',
      'AII': 'aii_students',
      'MI': 'mi_students',
      'MECATRONIQUE': 'mecatronique_students',
      'BAT': 'bat_students',
      'TP': 'tp_students'
    };

    const tableName = specialtyTableMap[specialtyCode.toUpperCase()];

    if (!tableName) {
      return res.status(404).json({ 
        error: 'Spécialité non trouvée',
        validCodes: Object.keys(specialtyTableMap)
      });
    }

    const connection = await pool.getConnection();

    try {
      // Get students from specialty table
      const query = `
        SELECT 
          st.id as specialty_record_id,
          st.student_id,
          st.user_id,
          st.enrollment_no,
          st.year_of_study,
          st.academic_year,
          st.current_semester,
          st.assigned_date,
          st.assignment_type,
          st.average_gpa,
          st.is_in_pfe,
          st.status,
          u.first_name,
          u.last_name,
          u.email,
          s.phone,
          s.date_of_birth,
          p.code as program_code,
          p.name as program_name
        FROM ${tableName} st
        INNER JOIN users u ON st.user_id = u.id
        INNER JOIN students s ON st.student_id = s.id
        INNER JOIN programs p ON s.program_id = p.id
        WHERE st.status = ?
        ORDER BY u.last_name, u.first_name
        LIMIT ? OFFSET ?
      `;

      const [students] = await connection.execute(query, [status, parseInt(limit), parseInt(offset)]);

      // Get total count
      const [countResult] = await connection.execute(
        `SELECT COUNT(*) as total FROM ${tableName} WHERE status = ?`,
        [status]
      );

      res.json({
        specialty: specialtyCode.toUpperCase(),
        table: tableName,
        students: students.map(s => ({
          specialtyRecordId: s.specialty_record_id,
          studentId: s.student_id,
          userId: s.user_id,
          enrollmentNo: s.enrollment_no,
          firstName: s.first_name,
          lastName: s.last_name,
          email: s.email,
          phone: s.phone,
          yearOfStudy: s.year_of_study,
          currentSemester: s.current_semester,
          academicYear: s.academic_year,
          gpa: parseFloat(s.average_gpa || 0),
          assignedDate: s.assigned_date,
          assignmentType: s.assignment_type,
          isInPFE: s.is_in_pfe === 1,
          status: s.status,
          program: {
            code: s.program_code,
            name: s.program_name
          }
        })),
        pagination: {
          total: countResult[0].total,
          limit: parseInt(limit),
          offset: parseInt(offset)
        }
      });

    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Get by specialty error:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des étudiants de la spécialité',
      message: error.message 
    });
  }
}

/**
 * Get student's specialty information
 * GET /api/students/:studentId/specialty-info
 */
async function getSpecialtyInfo(req, res) {
  try {
    const { studentId } = req.params;
    const connection = await pool.getConnection();

    try {
      // First, get student's current program to determine specialty
      const [studentData] = await connection.execute(`
        SELECT 
          s.id,
          s.enrollment_no,
          s.year_of_study,
          s.academic_year,
          s.current_semester,
          s.average_gpa,
          p.code as program_code,
          p.name as program_name,
          p.is_tronc_commun,
          p.requires_selection,
          d.code as department_code,
          d.name as department_name
        FROM students s
        INNER JOIN programs p ON s.program_id = p.id
        INNER JOIN departments d ON p.department_id = d.id
        WHERE s.id = ?
      `, [studentId]);

      if (studentData.length === 0) {
        return res.status(404).json({ error: 'Étudiant non trouvé' });
      }

      const student = studentData[0];

      // If student is in Tronc Commun, return basic info
      if (student.is_tronc_commun === 1) {
        return res.json({
          studentId: student.id,
          enrollmentNo: student.enrollment_no,
          inSpecialty: false,
          inTroncCommun: true,
          currentProgram: {
            code: student.program_code,
            name: student.program_name
          },
          department: {
            code: student.department_code,
            name: student.department_name
          },
          yearOfStudy: student.year_of_study,
          academicYear: student.academic_year,
          message: 'Étudiant en Tronc Commun, pas encore assigné à une spécialité'
        });
      }

      // Try to find student in specialty tables
      const specialtyTables = [
        { code: 'DSI', table: 'dsi_students' },
        { code: 'RSI', table: 'rsi_students' },
        { code: 'EI', table: 'ei_students' },
        { code: 'AII', table: 'aii_students' },
        { code: 'MI', table: 'mi_students' },
        { code: 'MECATRONIQUE', table: 'mecatronique_students' },
        { code: 'BAT', table: 'bat_students' },
        { code: 'TP', table: 'tp_students' }
      ];

      let specialtyInfo = null;

      for (const { code, table } of specialtyTables) {
        try {
          const [rows] = await connection.execute(`
            SELECT 
              id as specialty_record_id,
              enrolled_no as enrollment_no,
              year_of_study,
              academic_year,
              current_semester,
              assigned_date,
              assigned_by,
              previous_program,
              assignment_type,
              average_gpa,
              is_in_pfe,
              pfe_project_id,
              status,
              graduation_date,
              notes,
              created_at
            FROM ${table}
            WHERE student_id = ?
          `, [studentId]);

          if (rows.length > 0) {
            const record = rows[0];
            
            // Get assigned by user info if available
            let assignedByUser = null;
            if (record.assigned_by) {
              const [assignedBy] = await connection.execute(`
                SELECT first_name, last_name, email
                FROM users
                WHERE id = ?
              `, [record.assigned_by]);
              
              if (assignedBy.length > 0) {
                assignedByUser = assignedBy[0];
              }
            }

            specialtyInfo = {
              specialtyCode: code,
              specialtyTable: table,
              specialtyRecordId: record.specialty_record_id,
              assignedDate: record.assigned_date,
              assignmentType: record.assignment_type,
              previousProgram: record.previous_program,
              yearOfStudy: record.year_of_study,
              currentSemester: record.current_semester,
              academicYear: record.academic_year,
              gpa: parseFloat(record.average_gpa || 0),
              isInPFE: record.is_in_pfe === 1,
              pfeProjectId: record.pfe_project_id,
              status: record.status,
              graduationDate: record.graduation_date,
              notes: record.notes,
              assignedBy: assignedByUser,
              createdAt: record.created_at
            };
            break;
          }
        } catch (err) {
          // Table might not exist or query error, continue to next
          console.error(`Error checking ${table}:`, err.message);
        }
      }

      if (specialtyInfo) {
        res.json({
          studentId: student.id,
          enrollmentNo: student.enrollment_no,
          inSpecialty: true,
          inTroncCommun: false,
          currentProgram: {
            code: student.program_code,
            name: student.program_name
          },
          department: {
            code: student.department_code,
            name: student.department_name
          },
          specialty: specialtyInfo
        });
      } else {
        // Student has specialty program but not found in specialty tables
        res.json({
          studentId: student.id,
          enrollmentNo: student.enrollment_no,
          inSpecialty: false,
          inTroncCommun: false,
          currentProgram: {
            code: student.program_code,
            name: student.program_name
          },
          department: {
            code: student.department_code,
            name: student.department_name
          },
          message: 'Étudiant dans un programme de spécialité mais pas trouvé dans les tables de spécialité'
        });
      }

    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Get specialty info error:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des informations de spécialité',
      message: error.message 
    });
  }
}

/**
 * Move student to specialty (admin function)
 * POST /api/students/:studentId/move-to-specialty
 */
async function moveToSpecialty(req, res) {
  try {
    const { studentId } = req.params;
    const { targetSpecialtyCode, movedBy, reason, notes } = req.body;

    if (!targetSpecialtyCode || !movedBy) {
      return res.status(400).json({ 
        error: 'targetSpecialtyCode et movedBy requis'
      });
    }

    const specialtyTableMap = {
      'DSI': 'dsi_students',
      'RSI': 'rsi_students',
      'EI': 'ei_students',
      'AII': 'aii_students',
      'MI': 'mi_students',
      'MECATRONIQUE': 'mecatronique_students',
      'BAT': 'bat_students',
      'TP': 'tp_students'
    };

    const targetTable = specialtyTableMap[targetSpecialtyCode.toUpperCase()];

    if (!targetTable) {
      return res.status(404).json({ 
        error: 'Code de spécialité invalide',
        validCodes: Object.keys(specialtyTableMap)
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Get student's current info
      const [studentData] = await connection.execute(`
        SELECT 
          s.id,
          s.user_id,
          s.enrollment_no,
          s.year_of_study,
          s.academic_year,
          s.current_semester,
          s.average_gpa,
          s.program_id,
          p.code as current_program_code,
          p.name as current_program_name,
          p.id as current_program_id
        FROM students s
        INNER JOIN programs p ON s.program_id = p.id
        WHERE s.id = ?
        FOR UPDATE
      `, [studentId]);

      if (studentData.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: 'Étudiant non trouvé' });
      }

      const student = studentData[0];

      // Get target program ID
      const [targetProgram] = await connection.execute(`
        SELECT id, name
        FROM programs
        WHERE code = ?
      `, [targetSpecialtyCode.toUpperCase()]);

      if (targetProgram.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: 'Programme cible non trouvé' });
      }

      const targetProgramId = targetProgram[0].id;
      const targetProgramName = targetProgram[0].name;

      // Remove from current specialty table (if exists)
      for (const table of Object.values(specialtyTableMap)) {
        try {
          await connection.execute(`DELETE FROM ${table} WHERE student_id = ?`, [studentId]);
        } catch (err) {
          // Table might not have the record, continue
        }
      }

      // Generate UUID for new record
      function generateUUID() {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
          const r = Math.random() * 16 | 0;
          const v = c === 'x' ? r : (r & 0x3 | 0x8);
          return v.toString(16);
        });
      }

      // Insert into target specialty table
      const newRecordId = generateUUID();
      await connection.execute(`
        INSERT INTO ${targetTable} (
          id,
          student_id,
          user_id,
          enrollment_no,
          year_of_study,
          academic_year,
          current_semester,
          assigned_date,
          assigned_by,
          previous_program,
          assignment_type,
          average_gpa,
          status,
          notes,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, ?, 'manual', ?, 'active', ?, NOW())
      `, [
        newRecordId,
        student.id,
        student.user_id,
        student.enrollment_no,
        student.year_of_study,
        student.academic_year,
        student.current_semester,
        movedBy,
        student.current_program_name,
        student.average_gpa || 0,
        `Transféré depuis ${student.current_program_name}. Raison: ${reason || 'Non spécifiée'}. Notes: ${notes || 'Aucune'}`
      ]);

      // Update student's program
      await connection.execute(`
        UPDATE students
        SET program_id = ?, updated_at = NOW()
        WHERE id = ?
      `, [targetProgramId, studentId]);

      await connection.commit();

      res.json({
        success: true,
        message: 'Étudiant transféré avec succès',
        transfer: {
          studentId: student.id,
          enrollmentNo: student.enrollment_no,
          from: {
            programCode: student.current_program_code,
            programName: student.current_program_name
          },
          to: {
            programCode: targetSpecialtyCode.toUpperCase(),
            programName: targetProgramName,
            table: targetTable
          },
          transferDate: new Date().toISOString(),
          reason: reason || 'Non spécifiée'
        }
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Move to specialty error:', error);
    res.status(500).json({ 
      error: 'Erreur lors du transfert de spécialité',
      message: error.message 
    });
  }
}
