const pool = require('./db');
const axios = require('axios');

// Helper function to generate UUID
function generateUUID() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function(c) {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

// Helper function to get specialty table name from program code
function getSpecialtyTableName(programCode) {
  const tableMap = {
    'DSI': 'dsi_students',
    'RSI': 'rsi_students',
    'EI': 'ei_students',
    'AII': 'aii_students',
    'MI': 'mi_students',
    'MECATRONIQUE': 'mecatronique_students',
    'BAT': 'bat_students',
    'TP': 'tp_students'
  };
  return tableMap[programCode] || null;
}

// Check if student is eligible for specialty selection
async function checkEligibility(req, res) {
  try {
    const { studentId } = req.params;
    const connection = await pool.getConnection();

    try {
      // Get student's current program and academic info
      const [studentRows] = await connection.execute(`
        SELECT 
          s.id,
          s.user_id,
          s.enrollment_no,
          s.year_of_study,
          s.current_semester,
          s.program_id,
          p.code as program_code,
          p.name as program_name,
          p.year_level,
          p.is_tronc_commun,
          p.department_id,
          d.code as department_code,
          d.name as department_name,
          s.academic_year,
          COALESCE(s.average_gpa, 0) as gpa
        FROM students s
        INNER JOIN programs p ON s.program_id = p.id
        INNER JOIN departments d ON p.department_id = d.id
        WHERE s.id = ?
      `, [studentId]);

      if (studentRows.length === 0) {
        return res.status(404).json({ 
          eligible: false,
          error: 'Étudiant non trouvé' 
        });
      }

      const student = studentRows[0];

      // Check if already has a pending request
      const [pendingRequests] = await connection.execute(`
        SELECT id 
        FROM specialty_selection_requests 
        WHERE student_id = ? AND status = 'pending'
      `, [studentId]);

      if (pendingRequests.length > 0) {
        return res.json({
          eligible: false,
          reason: 'request_pending',
          message: 'Vous avez déjà une demande en attente',
          currentProgram: {
            code: student.program_code,
            name: student.program_name,
            department: student.department_name
          }
        });
      }

      // Check if already assigned to a specialty
      const [approvedRequests] = await connection.execute(`
        SELECT id, status, assigned_program_id
        FROM specialty_selection_requests 
        WHERE student_id = ? 
        AND status IN ('approved_first', 'approved_second')
      `, [studentId]);

      if (approvedRequests.length > 0) {
        return res.json({
          eligible: false,
          reason: 'already_assigned',
          message: 'Vous avez déjà été assigné à une spécialité',
          currentProgram: {
            code: student.program_code,
            name: student.program_name,
            department: student.department_name
          }
        });
      }

      // Check if in Tronc Commun (Year 1)
      if (!student.is_tronc_commun || student.year_level !== 1) {
        return res.json({
          eligible: false,
          reason: 'not_in_tronc_commun',
          message: 'Vous devez être en première année (Tronc Commun) pour demander une spécialité',
          currentProgram: {
            code: student.program_code,
            name: student.program_name,
            department: student.department_name
          }
        });
      }

      // Check if selection period is active (TODO: implement periods system)
      // For now, assume selection is always open

      // Eligible!
      res.json({
        eligible: true,
        student: {
          id: student.id,
          enrollmentNo: student.enrollment_no,
          yearOfStudy: student.year_of_study,
          currentSemester: student.current_semester,
          gpa: parseFloat(student.gpa),
          academicYear: student.academic_year
        },
        currentProgram: {
          code: student.program_code,
          name: student.program_name,
          department: student.department_name,
          departmentId: student.department_id
        },
        message: 'Vous êtes éligible pour faire une demande de spécialité'
      });

    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error checking eligibility:', error);
    res.status(500).json({ 
      eligible: false,
      error: 'Erreur lors de la vérification d\'éligibilité',
      message: error.message 
    });
  }
}

// Get available specialty programs for a department
async function getPrograms(req, res) {
  try {
    const { departmentId } = req.params;
    const connection = await pool.getConnection();

    try {
      const [programs] = await connection.execute(`
        SELECT 
          p.id,
          p.code,
          p.name,
          p.description,
          p.year_level,
          p.capacity,
          p.requires_selection,
          d.code as department_code,
          d.name as department_name,
          (SELECT COUNT(*) FROM specialty_selection_requests sr 
           WHERE sr.first_choice_program_id = p.id 
           AND sr.status IN ('pending', 'approved_first')) as first_choice_count,
          (SELECT COUNT(*) FROM specialty_selection_requests sr 
           WHERE sr.second_choice_program_id = p.id 
           AND sr.status IN ('pending', 'approved_second')) as second_choice_count
        FROM programs p
        INNER JOIN departments d ON p.department_id = d.id
        WHERE p.department_id = ?
        AND p.is_tronc_commun = FALSE
        AND p.requires_selection = TRUE
        ORDER BY p.code
      `, [departmentId]);

      const programsWithAvailability = programs.map(prog => ({
        id: prog.id,
        code: prog.code,
        name: prog.name,
        description: prog.description,
        yearLevel: prog.year_level,
        capacity: prog.capacity || 0,
        currentAssignments: prog.first_choice_count + prog.second_choice_count,
        available: prog.capacity ? (prog.capacity - prog.first_choice_count - prog.second_choice_count) > 0 : true,
        department: {
          code: prog.department_code,
          name: prog.department_name
        }
      }));

      res.json({
        departmentId,
        programs: programsWithAvailability,
        count: programsWithAvailability.length
      });

    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error fetching programs:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des programmes',
      message: error.message 
    });
  }
}

// Submit specialty selection request
async function submitRequest(req, res) {
  try {
    const { 
      studentId, 
      userId, 
      departmentId,
      currentProgramId, 
      firstChoiceProgramId, 
      secondChoiceProgramId 
    } = req.body;

    if (!studentId || !userId || !departmentId || !currentProgramId || !firstChoiceProgramId) {
      return res.status(400).json({ 
        error: 'Données manquantes',
        required: ['studentId', 'userId', 'departmentId', 'currentProgramId', 'firstChoiceProgramId']
      });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Get student's current GPA and academic year
      const [studentData] = await connection.execute(`
        SELECT average_gpa, academic_year
        FROM students
        WHERE id = ?
      `, [studentId]);

      if (studentData.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: 'Étudiant non trouvé' });
      }

      const { average_gpa, academic_year } = studentData[0];

      // Check if already has pending request
      const [existing] = await connection.execute(`
        SELECT id FROM specialty_selection_requests
        WHERE student_id = ? AND status = 'pending'
      `, [studentId]);

      if (existing.length > 0) {
        await connection.rollback();
        return res.status(400).json({ 
          error: 'Vous avez déjà une demande en attente' 
        });
      }

      // Create request
      const requestId = generateUUID();
      await connection.execute(`
        INSERT INTO specialty_selection_requests (
          id,
          student_id,
          user_id,
          department_id,
          current_program_id,
          current_academic_year,
          current_gpa,
          first_choice_program_id,
          second_choice_program_id,
          submission_date,
          status,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), 'pending', NOW())
      `, [
        requestId,
        studentId,
        userId,
        departmentId,
        currentProgramId,
        academic_year,
        average_gpa || 0,
        firstChoiceProgramId,
        secondChoiceProgramId || null
      ]);

      await connection.commit();

      // Get created request details
      const [requestDetails] = await connection.execute(`
        SELECT 
          ssr.id,
          ssr.submission_date,
          ssr.status,
          p1.code as first_choice_code,
          p1.name as first_choice_name,
          p2.code as second_choice_code,
          p2.name as second_choice_name
        FROM specialty_selection_requests ssr
        LEFT JOIN programs p1 ON ssr.first_choice_program_id = p1.id
        LEFT JOIN programs p2 ON ssr.second_choice_program_id = p2.id
        WHERE ssr.id = ?
      `, [requestId]);

      res.status(201).json({
        success: true,
        message: 'Demande de spécialité soumise avec succès',
        request: requestDetails[0]
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error submitting request:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la soumission de la demande',
      message: error.message 
    });
  }
}

// Get all specialty selection requests (admin)
async function getAllRequests(req, res) {
  try {
    const { status, departmentId, limit = 50, offset = 0 } = req.query;
    const connection = await pool.getConnection();

    try {
      let query = `
        SELECT 
          ssr.id,
          ssr.student_id,
          ssr.submission_date,
          ssr.status,
          ssr.current_gpa,
          ssr.reviewed_at,
          ssr.admin_comments,
          u.first_name,
          u.last_name,
          u.email,
          s.enrollment_no,
          d.code as department_code,
          d.name as department_name,
          cp.code as current_program_code,
          cp.name as current_program_name,
          p1.code as first_choice_code,
          p1.name as first_choice_name,
          p2.code as second_choice_code,
          p2.name as second_choice_name,
          ap.code as assigned_program_code,
          ap.name as assigned_program_name,
          reviewer.first_name as reviewer_first_name,
          reviewer.last_name as reviewer_last_name
        FROM specialty_selection_requests ssr
        INNER JOIN students s ON ssr.student_id = s.id
        INNER JOIN users u ON ssr.user_id = u.id
        INNER JOIN departments d ON ssr.department_id = d.id
        INNER JOIN programs cp ON ssr.current_program_id = cp.id
        LEFT JOIN programs p1 ON ssr.first_choice_program_id = p1.id
        LEFT JOIN programs p2 ON ssr.second_choice_program_id = p2.id
        LEFT JOIN programs ap ON ssr.assigned_program_id = ap.id
        LEFT JOIN users reviewer ON ssr.reviewed_by = reviewer.id
        WHERE 1=1
      `;

      const params = [];

      if (status) {
        query += ` AND ssr.status = ?`;
        params.push(status);
      }

      if (departmentId) {
        query += ` AND ssr.department_id = ?`;
        params.push(departmentId);
      }

      query += ` ORDER BY ssr.submission_date DESC LIMIT ? OFFSET ?`;
      params.push(parseInt(limit), parseInt(offset));

      const [requests] = await connection.execute(query, params);

      // Get total count
      let countQuery = `
        SELECT COUNT(*) as total
        FROM specialty_selection_requests ssr
        WHERE 1=1
      `;
      const countParams = [];

      if (status) {
        countQuery += ` AND ssr.status = ?`;
        countParams.push(status);
      }

      if (departmentId) {
        countQuery += ` AND ssr.department_id = ?`;
        countParams.push(departmentId);
      }

      const [countResult] = await connection.execute(countQuery, countParams);

      res.json({
        requests: requests.map(r => ({
          id: r.id,
          submissionDate: r.submission_date,
          status: r.status,
          gpa: parseFloat(r.current_gpa),
          reviewedAt: r.reviewed_at,
          adminComments: r.admin_comments,
          student: {
            id: r.student_id,
            firstName: r.first_name,
            lastName: r.last_name,
            email: r.email,
            enrollmentNo: r.enrollment_no
          },
          department: {
            code: r.department_code,
            name: r.department_name
          },
          currentProgram: {
            code: r.current_program_code,
            name: r.current_program_name
          },
          firstChoice: r.first_choice_code ? {
            code: r.first_choice_code,
            name: r.first_choice_name
          } : null,
          secondChoice: r.second_choice_code ? {
            code: r.second_choice_code,
            name: r.second_choice_name
          } : null,
          assignedProgram: r.assigned_program_code ? {
            code: r.assigned_program_code,
            name: r.assigned_program_name
          } : null,
          reviewer: r.reviewer_first_name ? {
            firstName: r.reviewer_first_name,
            lastName: r.reviewer_last_name
          } : null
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
    console.error('Error fetching requests:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des demandes',
      message: error.message 
    });
  }
}

// Get request by ID
async function getRequestById(req, res) {
  try {
    const { requestId } = req.params;
    const connection = await pool.getConnection();

    try {
      const [rows] = await connection.execute(`
        SELECT 
          ssr.*,
          u.first_name,
          u.last_name,
          u.email,
          s.enrollment_no,
          s.year_of_study,
          s.current_semester,
          d.code as department_code,
          d.name as department_name,
          cp.code as current_program_code,
          cp.name as current_program_name,
          p1.code as first_choice_code,
          p1.name as first_choice_name,
          p2.code as second_choice_code,
          p2.name as second_choice_name,
          ap.code as assigned_program_code,
          ap.name as assigned_program_name,
          reviewer.first_name as reviewer_first_name,
          reviewer.last_name as reviewer_last_name
        FROM specialty_selection_requests ssr
        INNER JOIN students s ON ssr.student_id = s.id
        INNER JOIN users u ON ssr.user_id = u.id
        INNER JOIN departments d ON ssr.department_id = d.id
        INNER JOIN programs cp ON ssr.current_program_id = cp.id
        LEFT JOIN programs p1 ON ssr.first_choice_program_id = p1.id
        LEFT JOIN programs p2 ON ssr.second_choice_program_id = p2.id
        LEFT JOIN programs ap ON ssr.assigned_program_id = ap.id
        LEFT JOIN users reviewer ON ssr.reviewed_by = reviewer.id
        WHERE ssr.id = ?
      `, [requestId]);

      if (rows.length === 0) {
        return res.status(404).json({ error: 'Demande non trouvée' });
      }

      const request = rows[0];

      res.json({
        id: request.id,
        submissionDate: request.submission_date,
        status: request.status,
        gpa: parseFloat(request.current_gpa),
        reviewedAt: request.reviewed_at,
        adminComments: request.admin_comments,
        rejectionReason: request.rejection_reason,
        student: {
          id: request.student_id,
          userId: request.user_id,
          firstName: request.first_name,
          lastName: request.last_name,
          email: request.email,
          enrollmentNo: request.enrollment_no,
          yearOfStudy: request.year_of_study,
          currentSemester: request.current_semester
        },
        department: {
          id: request.department_id,
          code: request.department_code,
          name: request.department_name
        },
        currentProgram: {
          id: request.current_program_id,
          code: request.current_program_code,
          name: request.current_program_name
        },
        firstChoice: {
          id: request.first_choice_program_id,
          code: request.first_choice_code,
          name: request.first_choice_name
        },
        secondChoice: request.second_choice_program_id ? {
          id: request.second_choice_program_id,
          code: request.second_choice_code,
          name: request.second_choice_name
        } : null,
        assignedProgram: request.assigned_program_id ? {
          id: request.assigned_program_id,
          code: request.assigned_program_code,
          name: request.assigned_program_name
        } : null,
        assignedToTable: request.assigned_to_table,
        reviewer: request.reviewer_first_name ? {
          firstName: request.reviewer_first_name,
          lastName: request.reviewer_last_name
        } : null
      });

    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error fetching request:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération de la demande',
      message: error.message 
    });
  }
}

// Approve first choice and assign student to specialty
async function approveFirstChoice(req, res) {
  try {
    const { requestId } = req.params;
    const { reviewedBy, adminComments } = req.body;

    if (!reviewedBy) {
      return res.status(400).json({ error: 'reviewedBy requis' });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Get request details
      const [requests] = await connection.execute(`
        SELECT 
          ssr.*,
          s.enrollment_no,
          s.year_of_study,
          s.current_semester,
          s.academic_year,
          p.code as program_code,
          p.name as program_name
        FROM specialty_selection_requests ssr
        INNER JOIN students s ON ssr.student_id = s.id
        INNER JOIN programs p ON ssr.first_choice_program_id = p.id
        WHERE ssr.id = ? AND ssr.status = 'pending'
        FOR UPDATE
      `, [requestId]);

      if (requests.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: 'Demande non trouvée ou déjà traitée' });
      }

      const request = requests[0];
      const specialtyTable = getSpecialtyTableName(request.program_code);

      if (!specialtyTable) {
        await connection.rollback();
        return res.status(400).json({ 
          error: 'Table de spécialité non trouvée',
          programCode: request.program_code
        });
      }

      // Create record in specialty table
      const specialtyRecordId = generateUUID();
      await connection.execute(`
        INSERT INTO ${specialtyTable} (
          id,
          student_id,
          user_id,
          enrollment_no,
          year_of_study,
          academic_year,
          current_semester,
          assigned_date,
          assigned_by,
          assignment_type,
          average_gpa,
          status,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, 'first_choice', ?, 'active', NOW())
      `, [
        specialtyRecordId,
        request.student_id,
        request.user_id,
        request.enrollment_no,
        request.year_of_study,
        request.academic_year,
        request.current_semester,
        reviewedBy,
        request.current_gpa
      ]);

      // Update request status
      await connection.execute(`
        UPDATE specialty_selection_requests
        SET 
          status = 'approved_first',
          assigned_program_id = ?,
          assigned_to_table = ?,
          reviewed_by = ?,
          reviewed_at = NOW(),
          admin_comments = ?,
          updated_at = NOW()
        WHERE id = ?
      `, [
        request.first_choice_program_id,
        specialtyTable,
        reviewedBy,
        adminComments || null,
        requestId
      ]);

      // Update student's program in students table
      await connection.execute(`
        UPDATE students
        SET 
          program_id = ?,
          year_of_study = 2,
          updated_at = NOW()
        WHERE id = ?
      `, [request.first_choice_program_id, request.student_id]);

      await connection.commit();

      res.json({
        success: true,
        message: 'Premier choix approuvé et étudiant assigné avec succès',
        assignedTo: {
          programCode: request.program_code,
          programName: request.program_name,
          table: specialtyTable,
          assignmentType: 'first_choice'
        }
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error approving first choice:', error);
    res.status(500).json({ 
      error: 'Erreur lors de l\'approbation du premier choix',
      message: error.message 
    });
  }
}

// Approve second choice (auto-assignment after first choice rejection)
async function approveSecondChoice(req, res) {
  try {
    const { requestId } = req.params;
    const { reviewedBy, adminComments, rejectionReason } = req.body;

    if (!reviewedBy) {
      return res.status(400).json({ error: 'reviewedBy requis' });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Get request details
      const [requests] = await connection.execute(`
        SELECT 
          ssr.*,
          s.enrollment_no,
          s.year_of_study,
          s.current_semester,
          s.academic_year,
          p.code as program_code,
          p.name as program_name
        FROM specialty_selection_requests ssr
        INNER JOIN students s ON ssr.student_id = s.id
        INNER JOIN programs p ON ssr.second_choice_program_id = p.id
        WHERE ssr.id = ? AND ssr.status = 'pending'
        FOR UPDATE
      `, [requestId]);

      if (requests.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: 'Demande non trouvée ou déjà traitée' });
      }

      const request = requests[0];

      if (!request.second_choice_program_id) {
        await connection.rollback();
        return res.status(400).json({ 
          error: 'Aucun deuxième choix spécifié pour cette demande' 
        });
      }

      const specialtyTable = getSpecialtyTableName(request.program_code);

      if (!specialtyTable) {
        await connection.rollback();
        return res.status(400).json({ 
          error: 'Table de spécialité non trouvée',
          programCode: request.program_code
        });
      }

      // Create record in specialty table (auto-assigned to second choice)
      const specialtyRecordId = generateUUID();
      await connection.execute(`
        INSERT INTO ${specialtyTable} (
          id,
          student_id,
          user_id,
          enrollment_no,
          year_of_study,
          academic_year,
          current_semester,
          assigned_date,
          assigned_by,
          assignment_type,
          average_gpa,
          status,
          notes,
          created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW(), ?, 'second_choice', ?, 'active', ?, NOW())
      `, [
        specialtyRecordId,
        request.student_id,
        request.user_id,
        request.enrollment_no,
        request.year_of_study,
        request.academic_year,
        request.current_semester,
        reviewedBy,
        request.current_gpa,
        `Auto-assigné au deuxième choix. Raison du rejet: ${rejectionReason || 'Non spécifiée'}`
      ]);

      // Update request status
      await connection.execute(`
        UPDATE specialty_selection_requests
        SET 
          status = 'approved_second',
          assigned_program_id = ?,
          assigned_to_table = ?,
          reviewed_by = ?,
          reviewed_at = NOW(),
          admin_comments = ?,
          rejection_reason = ?,
          updated_at = NOW()
        WHERE id = ?
      `, [
        request.second_choice_program_id,
        specialtyTable,
        reviewedBy,
        adminComments || 'Premier choix rejeté, deuxième choix approuvé automatiquement',
        rejectionReason || null,
        requestId
      ]);

      // Update student's program in students table
      await connection.execute(`
        UPDATE students
        SET 
          program_id = ?,
          year_of_study = 2,
          updated_at = NOW()
        WHERE id = ?
      `, [request.second_choice_program_id, request.student_id]);

      await connection.commit();

      res.json({
        success: true,
        message: 'Premier choix rejeté, deuxième choix approuvé automatiquement',
        assignedTo: {
          programCode: request.program_code,
          programName: request.program_name,
          table: specialtyTable,
          assignmentType: 'second_choice'
        },
        rejectionReason: rejectionReason
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error approving second choice:', error);
    res.status(500).json({ 
      error: 'Erreur lors de l\'approbation du deuxième choix',
      message: error.message 
    });
  }
}

// Reject both choices
async function rejectBoth(req, res) {
  try {
    const { requestId } = req.params;
    const { reviewedBy, adminComments, rejectionReason } = req.body;

    if (!reviewedBy || !rejectionReason) {
      return res.status(400).json({ error: 'reviewedBy et rejectionReason requis' });
    }

    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      // Get request details
      const [requests] = await connection.execute(`
        SELECT id, status
        FROM specialty_selection_requests
        WHERE id = ? AND status = 'pending'
        FOR UPDATE
      `, [requestId]);

      if (requests.length === 0) {
        await connection.rollback();
        return res.status(404).json({ error: 'Demande non trouvée ou déjà traitée' });
      }

      // Update request status to rejected
      await connection.execute(`
        UPDATE specialty_selection_requests
        SET 
          status = 'rejected_both',
          reviewed_by = ?,
          reviewed_at = NOW(),
          admin_comments = ?,
          rejection_reason = ?,
          updated_at = NOW()
        WHERE id = ?
      `, [
        reviewedBy,
        adminComments || null,
        rejectionReason,
        requestId
      ]);

      await connection.commit();

      res.json({
        success: true,
        message: 'Les deux choix ont été rejetés',
        rejectionReason: rejectionReason
      });

    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error rejecting both choices:', error);
    res.status(500).json({ 
      error: 'Erreur lors du rejet des choix',
      message: error.message 
    });
  }
}

// Get selection periods
async function getPeriods(req, res) {
  try {
    const connection = await pool.getConnection();

    try {
      // TODO: Implement periods table and logic
      // For now, return a default open period
      res.json({
        periods: [
          {
            id: 'default-2024-2025',
            name: 'Sélection de spécialité 2024-2025',
            academicYear: '2024-2025',
            startDate: '2024-09-01',
            endDate: '2025-06-30',
            isActive: true,
            description: 'Période de sélection pour l\'année académique 2024-2025'
          }
        ],
        message: 'Système de périodes à implémenter'
      });

    } finally {
      connection.release();
    }

  } catch (error) {
    console.error('Error fetching periods:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des périodes',
      message: error.message 
    });
  }
}

// Create selection period (admin only)
async function createPeriod(req, res) {
  try {
    // TODO: Implement period creation
    res.status(501).json({ 
      error: 'Non implémenté',
      message: 'La création de périodes sera implémentée dans une future version'
    });

  } catch (error) {
    console.error('Error creating period:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la création de la période',
      message: error.message 
    });
  }
}

module.exports = {
  checkEligibility,
  getPrograms,
  submitRequest,
  getAllRequests,
  getRequestById,
  approveFirstChoice,
  approveSecondChoice,
  rejectBoth,
  getPeriods,
  createPeriod
};
