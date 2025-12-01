// Service Specialty Requests - Controller
const crypto = require('crypto');
const { query, withTransaction } = require('./db');
const {
  createHttpError,
  handleControllerError,
  parsePaginationParams,
  sanitizeSearchTerm,
  sanitizeString,
  isUuid,
  ensureUuid
} = require('../lib/controller-helpers');

const SERVICE_NAME = 'specialty-requests';

// ============================================================================
// Helper Functions
// ============================================================================

function mapRequest(row) {
  return {
    id: row.id,
    student_id: row.student_id,
    student_name: row.student_name || null,
    student_email: row.student_email || null,
    academic_year: row.academic_year,
    current_department_id: row.current_department_id,
    current_department_name: row.current_department_name || null,
    current_program_id: row.current_program_id,
    current_program_name: row.current_program_name || null,
    current_level_id: row.current_level_id,
    current_level_name: row.current_level_name || null,
    preferred_program_id: row.preferred_program_id,
    preferred_program_name: row.preferred_program_name || null,
    alternate_program_id: row.alternate_program_id,
    alternate_program_name: row.alternate_program_name || null,
    assigned_program_id: row.assigned_program_id,
    assigned_program_name: row.assigned_program_name || null,
    current_gpa: parseFloat(row.current_gpa),
    key_subjects_grades: row.key_subjects_grades ? JSON.parse(row.key_subjects_grades) : null,
    status: row.status,
    student_comments: row.student_comments,
    submission_date: row.submission_date,
    decision_date: row.decision_date,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

const BASE_SELECT = `
  SELECT
    sr.id,
    sr.student_id,
    sr.academic_year,
    sr.current_department_id,
    sr.current_program_id,
    sr.current_level_id,
    sr.preferred_program_id,
    sr.alternate_program_id,
    sr.assigned_program_id,
    sr.current_gpa,
    sr.key_subjects_grades,
    sr.status,
    sr.student_comments,
    sr.submission_date,
    sr.decision_date,
    sr.created_at,
    sr.updated_at,
    CONCAT(u.first_name, ' ', u.last_name) AS student_name,
    u.email AS student_email,
    d.name AS current_department_name,
    cp.name AS current_program_name,
    l.name AS current_level_name,
    pp.name AS preferred_program_name,
    ap.name AS alternate_program_name,
    asp.name AS assigned_program_name
  FROM specialty_requests sr
  INNER JOIN students s ON s.id = sr.student_id
  INNER JOIN users u ON u.id = s.user_id
  LEFT JOIN departments d ON d.id = sr.current_department_id
  LEFT JOIN programs cp ON cp.id = sr.current_program_id
  LEFT JOIN levels l ON l.id = sr.current_level_id
  LEFT JOIN programs pp ON pp.id = sr.preferred_program_id
  LEFT JOIN programs ap ON ap.id = sr.alternate_program_id
  LEFT JOIN programs asp ON asp.id = sr.assigned_program_id
`;

// ============================================================================
// STUDENT ENDPOINTS
// ============================================================================

/**
 * Submit a new specialty request
 * POST /api/specialty-requests
 */
async function submitRequest(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié.', {
        codeName: 'Unauthorized',
        errorType: 'auth'
      });
    }

    const {
      academicYear,
      preferredProgramId,
      alternateProgramId,
      studentComments
    } = req.body;

    // Validate required fields
    if (!academicYear || !preferredProgramId) {
      throw createHttpError(400, 'Année académique et spécialité préférée requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    ensureUuid(preferredProgramId);
    if (alternateProgramId) {
      ensureUuid(alternateProgramId);
    }

    let newRequest;

    await withTransaction(async (connection) => {
      // Get student record
      const [students] = await connection.execute(
        'SELECT id, program_id, level_id FROM students WHERE user_id = ?',
        [userId]
      );

      if (!students.length) {
        throw createHttpError(404, 'Profil étudiant introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const student = students[0];
      const studentId = student.id;

      // Get student's department
      const [programs] = await connection.execute(
        'SELECT department_id FROM programs WHERE id = ?',
        [student.program_id]
      );

      if (!programs.length) {
        throw createHttpError(404, 'Programme actuel introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const departmentId = programs[0].department_id;

      // Check if student already has a request for this academic year
      const [existingRequests] = await connection.execute(
        'SELECT id FROM specialty_requests WHERE student_id = ? AND academic_year = ?',
        [studentId, academicYear]
      );

      if (existingRequests.length > 0) {
        throw createHttpError(409, 'Vous avez déjà soumis une demande pour cette année académique.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Check if request period is active
      const [periods] = await connection.execute(
        `SELECT id FROM request_periods 
         WHERE academic_year = ? 
         AND (department_id = ? OR department_id IS NULL)
         AND is_active = TRUE
         AND CURDATE() BETWEEN start_date AND end_date`,
        [academicYear, departmentId]
      );

      if (periods.length === 0) {
        throw createHttpError(400, 'La période de soumission des demandes n\'est pas ouverte.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }

      // Check if student has passed first year (GPA >= 10) - REQUIRED FOR SUBMISSION
      let studentGPA = 0;
      try {
        const axios = require('axios');
        const gpaResponse = await axios.get(
          `http://localhost:5009/api/grades/students/${studentId}/gpa`,
          {
            params: { levelId: student.level_id, academicYear },
            headers: { 'Authorization': req.headers.authorization }
          }
        );
        
        if (gpaResponse.data) {
          studentGPA = gpaResponse.data.gpa;
          
          // BLOCK submission if GPA < 10
          if (studentGPA < 10) {
            throw createHttpError(403, `Vous devez avoir une moyenne ≥ 10/20 pour soumettre une demande. Votre moyenne: ${studentGPA.toFixed(2)}/20`, {
              codeName: 'InsufficientGPA',
              errorType: 'validation',
              current_gpa: studentGPA,
              required_gpa: 10
            });
          }
        }
      } catch (error) {
        if (error.status === 403) {
          throw error; // Re-throw GPA validation errors
        }
        console.warn('Could not check GPA, proceeding without validation:', error.message);
      }

      // Calculate GPA (simplified - will be enhanced with service-grades integration)
      // For now, use a placeholder or fetch from grades table
      const currentGpa = 0.00; // TODO: Call service-grades API

      // Get key subjects grades (placeholder)
      const keySubjectsGrades = null; // TODO: Fetch from grades

      // Create the request
      const requestId = crypto.randomUUID();
      await connection.execute(
        `INSERT INTO specialty_requests (
          id, student_id, academic_year, current_department_id,
          current_program_id, current_level_id, preferred_program_id,
          alternate_program_id, current_gpa, key_subjects_grades,
          student_comments, status, submission_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NOW())`,
        [
          requestId,
          studentId,
          academicYear,
          departmentId,
          student.program_id,
          student.level_id,
          preferredProgramId,
          alternateProgramId || null,
          currentGpa,
          keySubjectsGrades,
          studentComments || null
        ]
      );

      // Update student status
      await connection.execute(
        'UPDATE students SET specialty_request_status = ? WHERE id = ?',
        ['pending', studentId]
      );

      // Fetch the created request
      const [rows] = await connection.execute(
        `${BASE_SELECT} WHERE sr.id = ?`,
        [requestId]
      );

      newRequest = rows[0];
    });

    return res.status(201).json(mapRequest(newRequest));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la soumission de la demande.'
    });
  }
}

/**
 * Get student's own requests
 * GET /api/specialty-requests/my-requests
 */
async function getMyRequests(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié.', {
        codeName: 'Unauthorized',
        errorType: 'auth'
      });
    }

    const rows = await query(
      `${BASE_SELECT}
       WHERE s.user_id = ?
       ORDER BY sr.submission_date DESC`,
      [userId]
    );

    return res.json(rows.map(mapRequest));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des demandes.'
    });
  }
}

/**
 * Get specific request details
 * GET /api/specialty-requests/:id
 */
async function getRequestById(req, res) {
  try {
    const { id } = req.params;
    ensureUuid(id);

    const rows = await query(
      `${BASE_SELECT} WHERE sr.id = ?`,
      [id]
    );

    if (!rows.length) {
      throw createHttpError(404, 'Demande introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    // Get evaluations
    const evaluations = await query(
      `SELECT 
         re.id,
         re.decision,
         re.comments,
         re.evaluated_at,
         CONCAT(u.first_name, ' ', u.last_name) AS evaluator_name
       FROM request_evaluations re
       INNER JOIN users u ON u.id = re.evaluator_id
       WHERE re.request_id = ?
       ORDER BY re.evaluated_at DESC`,
      [id]
    );

    const request = mapRequest(rows[0]);
    request.evaluations = evaluations;

    return res.json(request);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement de la demande.'
    });
  }
}

/**
 * Update request (only if pending)
 * PUT /api/specialty-requests/:id
 */
async function updateRequest(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    ensureUuid(id);

    const {
      preferredProgramId,
      alternateProgramId,
      studentComments
    } = req.body;

    let updatedRequest;

    await withTransaction(async (connection) => {
      // Check if request belongs to user and is pending
      const [requests] = await connection.execute(
        `SELECT sr.id, sr.status, s.user_id 
         FROM specialty_requests sr
         INNER JOIN students s ON s.id = sr.student_id
         WHERE sr.id = ?`,
        [id]
      );

      if (!requests.length) {
        throw createHttpError(404, 'Demande introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const request = requests[0];

      if (request.user_id !== userId) {
        throw createHttpError(403, 'Non autorisé.', {
          codeName: 'ForbiddenError',
          errorType: 'forbidden'
        });
      }

      if (request.status !== 'pending') {
        throw createHttpError(400, 'Seules les demandes en attente peuvent être modifiées.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }

      // Update request
      await connection.execute(
        `UPDATE specialty_requests 
         SET preferred_program_id = ?,
             alternate_program_id = ?,
             student_comments = ?
         WHERE id = ?`,
        [
          preferredProgramId || null,
          alternateProgramId || null,
          studentComments || null,
          id
        ]
      );

      // Fetch updated request
      const [rows] = await connection.execute(
        `${BASE_SELECT} WHERE sr.id = ?`,
        [id]
      );

      updatedRequest = rows[0];
    });

    return res.json(mapRequest(updatedRequest));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour de la demande.'
    });
  }
}

/**
 * Cancel request
 * DELETE /api/specialty-requests/:id
 */
async function cancelRequest(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    ensureUuid(id);

    await withTransaction(async (connection) => {
      // Check if request belongs to user and can be cancelled
      const [requests] = await connection.execute(
        `SELECT sr.id, sr.status, sr.student_id, s.user_id 
         FROM specialty_requests sr
         INNER JOIN students s ON s.id = sr.student_id
         WHERE sr.id = ?`,
        [id]
      );

      if (!requests.length) {
        throw createHttpError(404, 'Demande introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const request = requests[0];

      if (request.user_id !== userId) {
        throw createHttpError(403, 'Non autorisé.', {
          codeName: 'ForbiddenError',
          errorType: 'forbidden'
        });
      }

      if (!['pending', 'under_review'].includes(request.status)) {
        throw createHttpError(400, 'Cette demande ne peut plus être annulée.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }

      // Update status to cancelled
      await connection.execute(
        'UPDATE specialty_requests SET status = ? WHERE id = ?',
        ['cancelled', id]
      );

      // Update student status
      await connection.execute(
        'UPDATE students SET specialty_request_status = ? WHERE id = ?',
        ['none', request.student_id]
      );
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de l\'annulation de la demande.'
    });
  }
}

// ============================================================================
// ADMIN ENDPOINTS
// ============================================================================

/**
 * List all requests (with filters)
 * GET /api/specialty-requests
 */
async function listAllRequests(req, res) {
  try {
    const { page, pageSize, offset } = parsePaginationParams(req.query, {
      defaultPageSize: 25,
      maxPageSize: 100
    });

    const searchTerm = sanitizeSearchTerm(req.query?.search);
    const statusFilter = sanitizeString(req.query?.status || '');
    const departmentFilter = sanitizeString(req.query?.departmentId || '');
    const academicYearFilter = sanitizeString(req.query?.academicYear || '');

    const filters = [];
    const conditions = [];

    if (searchTerm) {
      conditions.push('(LOWER(u.first_name) LIKE ? OR LOWER(u.last_name) LIKE ? OR LOWER(u.email) LIKE ?)');
      const likeTerm = `%${searchTerm.toLowerCase()}%`;
      filters.push(likeTerm, likeTerm, likeTerm);
    }

    if (statusFilter && ['pending', 'under_review', 'approved', 'rejected', 'cancelled'].includes(statusFilter)) {
      conditions.push('sr.status = ?');
      filters.push(statusFilter);
    }

    if (departmentFilter && isUuid(departmentFilter)) {
      conditions.push('sr.current_department_id = ?');
      filters.push(departmentFilter);
    }

    if (academicYearFilter) {
      conditions.push('sr.academic_year = ?');
      filters.push(academicYearFilter);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `${BASE_SELECT} ${whereClause} 
       ORDER BY sr.submission_date DESC 
       LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total 
       FROM specialty_requests sr
       INNER JOIN students s ON s.id = sr.student_id
       INNER JOIN users u ON u.id = s.user_id
       ${whereClause}`,
      filters
    );

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapRequest));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des demandes.'
    });
  }
}

/**
 * Evaluate request (approve/reject)
 * POST /api/specialty-requests/:id/evaluate
 */
async function evaluateRequest(req, res) {
  try {
    const { id } = req.params;
    const userId = req.user?.id;
    ensureUuid(id);

    const { decision, comments } = req.body;

    if (!['approve', 'reject'].includes(decision)) {
      throw createHttpError(400, 'Décision invalide. Utilisez "approve" ou "reject".', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    let updatedRequest;

    await withTransaction(async (connection) => {
      // Get request details
      const [requests] = await connection.execute(
        `SELECT sr.*, s.user_id AS student_user_id
         FROM specialty_requests sr
         INNER JOIN students s ON s.id = sr.student_id
         WHERE sr.id = ?`,
        [id]
      );

      if (!requests.length) {
        throw createHttpError(404, 'Demande introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const request = requests[0];

      if (request.status !== 'pending' && request.status !== 'under_review') {
        throw createHttpError(400, 'Cette demande a déjà été évaluée.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }

      // Record evaluation
      const evaluationId = crypto.randomUUID();
      await connection.execute(
        `INSERT INTO request_evaluations (id, request_id, evaluator_id, decision, comments)
         VALUES (?, ?, ?, ?, ?)`,
        [evaluationId, id, userId, decision, comments || null]
      );

      let newStatus;
      let assignedProgramId = null;

      if (decision === 'approve') {
        newStatus = 'approved';
        assignedProgramId = request.preferred_program_id;

        // Update student's program
        await connection.execute(
          'UPDATE students SET program_id = ?, specialty_request_status = ? WHERE id = ?',
          [assignedProgramId, 'approved', request.student_id]
        );

        // Record in history
        const historyId = crypto.randomUUID();
        await connection.execute(
          `INSERT INTO student_program_history (
            id, student_id, program_id, level_id, academic_year,
            assignment_type, assigned_by, effective_date
          ) VALUES (?, ?, ?, ?, ?, 'request_approved', ?, CURDATE())`,
          [historyId, request.student_id, assignedProgramId, request.current_level_id, request.academic_year, userId]
        );
      } else {
        // Rejection - check if alternate program exists
        if (request.alternate_program_id) {
          newStatus = 'approved'; // Still approved, but with alternate
          assignedProgramId = request.alternate_program_id;

          await connection.execute(
            'UPDATE students SET program_id = ?, specialty_request_status = ? WHERE id = ?',
            [assignedProgramId, 'approved', request.student_id]
          );

          // Record in history
          const historyId = crypto.randomUUID();
          await connection.execute(
            `INSERT INTO student_program_history (
              id, student_id, program_id, level_id, academic_year,
              assignment_type, assigned_by, effective_date, notes
            ) VALUES (?, ?, ?, ?, ?, 'request_approved', ?, CURDATE(), ?)`,
            [historyId, request.student_id, assignedProgramId, request.current_level_id, request.academic_year, userId, 'Assigned alternate after preferred rejection']
          );
        } else {
          newStatus = 'rejected';
          await connection.execute(
            'UPDATE students SET specialty_request_status = ? WHERE id = ?',
            ['none', request.student_id]
          );
        }
      }

      // Update request
      await connection.execute(
        `UPDATE specialty_requests 
         SET status = ?, assigned_program_id = ?, decision_date = NOW()
         WHERE id = ?`,
        [newStatus, assignedProgramId, id]
      );

      // Fetch updated request
      const [rows] = await connection.execute(
        `${BASE_SELECT} WHERE sr.id = ?`,
        [id]
      );

      updatedRequest = rows[0];

      // TODO: Send notification to student
    });

    return res.json(mapRequest(updatedRequest));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de l\'évaluation de la demande.'
    });
  }
}

/**
 * Get statistics
 * GET /api/specialty-requests/stats
 */
async function getStatistics(req, res) {
  try {
    const academicYear = sanitizeString(req.query?.academicYear || '');
    const departmentId = sanitizeString(req.query?.departmentId || '');

    const filters = [];
    const conditions = [];

    if (academicYear) {
      conditions.push('academic_year = ?');
      filters.push(academicYear);
    }

    if (departmentId) {
      if (!isUuid(departmentId)) {
        return res.status(400).json({ error: 'ValidationError', message: 'Identifiant de département invalide.' });
      }
      conditions.push('current_department_id = ?');
      filters.push(departmentId);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    // Overall stats
    const overallStats = await query(
      `SELECT 
         COUNT(*) AS total_requests,
         SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) AS pending_count,
         SUM(CASE WHEN status = 'under_review' THEN 1 ELSE 0 END) AS under_review_count,
         SUM(CASE WHEN status = 'approved' THEN 1 ELSE 0 END) AS approved_count,
         SUM(CASE WHEN status = 'rejected' THEN 1 ELSE 0 END) AS rejected_count,
         AVG(current_gpa) AS avg_gpa
       FROM specialty_requests
       ${whereClause}`,
      filters
    );

    // By program
    const byProgram = await query(
      `SELECT 
         p.name AS program_name,
         COUNT(*) AS request_count,
         AVG(sr.current_gpa) AS avg_gpa
       FROM specialty_requests sr
       INNER JOIN programs p ON p.id = sr.preferred_program_id
       ${whereClause}
       GROUP BY p.id, p.name
       ORDER BY request_count DESC`,
      filters
    );

    return res.json({
      overall: overallStats[0],
      by_program: byProgram
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des statistiques.'
    });
  }
}

/**
 * Check eligibility
 * GET /api/specialty-requests/eligibility
 */
async function checkEligibility(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié.', {
        codeName: 'Unauthorized',
        errorType: 'auth'
      });
    }

    // Get student info with level details
    const [students] = await query(
      `SELECT s.id, s.program_id, s.level_id, s.specialty_request_status,
              p.is_tronc_commun, p.department_id,
              l.code as level_code, l.name as level_name
       FROM students s
       INNER JOIN programs p ON p.id = s.program_id
       LEFT JOIN levels l ON l.id = s.level_id
       WHERE s.user_id = ?`,
      [userId]
    );

    if (!students.length) {
      return res.json({
        eligible: false,
        reason: 'Profil étudiant introuvable.'
      });
    }

    const student = students[0];

    // Check if in Tronc Commun
    if (!student.is_tronc_commun) {
      return res.json({
        eligible: false,
        reason: 'Vous devez être en Tronc Commun pour soumettre une demande.'
      });
    }

    // Check if student is in first year (level 1)
    if (!student.level_code || !student.level_code.includes('1')) {
      return res.json({
        eligible: false,
        reason: 'Seuls les étudiants de première année peuvent soumettre une demande de spécialité.'
      });
    }

    // Check if already has pending request
    if (student.specialty_request_status === 'pending') {
      return res.json({
        eligible: false,
        reason: 'Vous avez déjà une demande en attente.'
      });
    }

    // Check if request period is active and get academic year
    const currentYear = new Date().getFullYear();
    const academicYear = `${currentYear}-${currentYear + 1}`;
    
    // Check if student has passed first year (GPA >= 10) - but still show the page
    let hasPassedFirstYear = false;
    let currentGPA = 0;
    
    try {
      // Get student's GPA for first year
      const axios = require('axios');
      const gpaResponse = await axios.get(
        `http://localhost:5009/api/grades/students/${student.id}/gpa`,
        {
          params: { levelId: student.level_id, academicYear },
          headers: { 'Authorization': req.headers.authorization }
        }
      );
      
      if (gpaResponse.data) {
        currentGPA = gpaResponse.data.gpa;
        hasPassedFirstYear = currentGPA >= 10;
      }
    } catch (error) {
      console.warn('Could not check GPA:', error.message);
    }

    const [periods] = await query(
      `SELECT id FROM request_periods 
       WHERE academic_year = ? 
       AND (department_id = ? OR department_id IS NULL)
       AND is_active = TRUE
       AND CURDATE() BETWEEN start_date AND end_date`,
      [academicYear, student.department_id]
    );

    if (periods.length === 0) {
      return res.json({
        eligible: false,
        reason: 'La période de soumission n\'est pas ouverte.'
      });
    }

    // Get available programs
    const availablePrograms = await query(
      `SELECT id, code, name, description
       FROM programs 
       WHERE department_id = ? AND is_tronc_commun = FALSE
       ORDER BY name`,
      [student.department_id]
    );

    return res.json({
      eligible: true,
      can_submit: hasPassedFirstYear, // Can only submit if passed first year
      student_id: student.id,
      current_program_id: student.program_id,
      current_level_id: student.level_id,
      academic_year: academicYear,
      current_gpa: currentGPA,
      has_passed_first_year: hasPassedFirstYear,
      gpa_requirement: 10.0,
      available_programs: availablePrograms
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la vérification d\'éligibilité.'
    });
  }
}

module.exports = {
  // Student endpoints
  submitRequest,
  getMyRequests,
  getRequestById,
  updateRequest,
  cancelRequest,
  
  // Admin endpoints
  getAllRequests: listAllRequests,
  evaluateRequest,
  getStatistics,
  checkEligibility
};
