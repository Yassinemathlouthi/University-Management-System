// Service Groupes - Controller (MySQL - groups_tbl table)
const crypto = require('crypto');
const { query, withTransaction } = require('./db');
const {
  createHttpError,
  handleControllerError,
  parsePaginationParams,
  sanitizeSearchTerm,
  sanitizeString,
  isUuid
} = require('../lib/controller-helpers');
const CodeGeneratorService = require('../lib/code-generator');
const { validateCodeFormat, FORMAT_DESCRIPTIONS } = require('../lib/validation-helpers');

const SERVICE_NAME = 'groupes';
const CODE_REGEX = /^[A-Za-z0-9-]{2,20}$/;

const BASE_SELECT = `
  SELECT
    g.id,
    g.code,
    g.name,
    g.level_id,
    g.program_id,
    g.academic_year,
    g.semester_number,
    g.class_number,
    g.section_id,
    g.created_at,
    g.updated_at,
    l.name AS level_name,
    l.ordinal AS level_ordinal,
    l.program_id,
    p.code AS program_code,
    p.name AS program_name,
    d.id AS department_id,
    d.code AS department_code,
    d.name AS department_name,
    p.code AS specialty_code,
    p.name AS specialty_name,
    sec.section AS section_name
  FROM groups_tbl g
  LEFT JOIN levels l ON l.id = g.level_id
  LEFT JOIN programs p ON p.id = g.program_id
  LEFT JOIN departments d ON d.id = p.department_id
  LEFT JOIN group_sections sec ON sec.id = g.section_id
`;

function mapGroup(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    level_id: row.level_id,
    level_name: row.level_name,
    level_ordinal: row.level_ordinal,
    program_id: row.program_id,
    program_code: row.program_code,
    program_name: row.program_name,
    department_id: row.department_id,
    department_code: row.department_code,
    department_name: row.department_name,
    // Phase 3: New semester fields
    specialty_id: row.program_id,
    specialty_code: row.specialty_code,
    specialty_name: row.specialty_name,
    academic_year: row.academic_year,
    semester_number: row.semester_number,
    class_number: row.class_number,
    section_id: row.section_id,
    section_name: row.section_name,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateGroupPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw createHttpError(400, 'Le corps de la requête doit être un objet JSON.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const code = sanitizeString(payload.code).toUpperCase();
  const validation = validateCodeFormat(code, 'GROUP_CODE');
  if (!validation.valid) {
    throw createHttpError(400, validation.message + ' Format attendu: ' + FORMAT_DESCRIPTIONS.GROUP_CODE, {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const name = sanitizeString(payload.name);
  if (name.length < 3 || name.length > 150) {
    throw createHttpError(400, 'Le nom doit contenir entre 3 et 150 caractères.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  // Accept both UUID (from dynamic API) and simple values (1, 2, 3, M1, M2)
  const levelId = sanitizeString(payload.levelId || payload.level_id);
  if (!levelId) {
    throw createHttpError(400, 'Identifiant de niveau requis.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  // Also accept specialtyId for mapping simple level values
  const specialtyId = sanitizeString(payload.specialtyId || payload.specialty_id || '');

  // Phase 3: Accept semester-related fields
  const academicYear = payload.academicYear || payload.academic_year || 1;
  const semesterNumber = payload.semesterNumber || payload.semester_number || 1;
  const classNumber = payload.classNumber || payload.class_number || 1;
  const sectionId = sanitizeString(payload.sectionId || payload.section_id || '');
  
  // New field: advisor_id (optional)
  const advisorId = payload.advisorId || payload.advisor_id || null;
  if (advisorId && !isUuid(advisorId)) {
    throw createHttpError(400, 'Identifiant de conseiller invalide.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  return { 
    code, 
    name, 
    levelId, 
    specialtyId,
    academicYear: parseInt(academicYear),
    semesterNumber: parseInt(semesterNumber),
    classNumber: parseInt(classNumber),
    sectionId,
    advisorId
  };
}

async function getAllGroupes(req, res) {
  try {
    const { page, pageSize, offset } = parsePaginationParams(req.query, {
      defaultPageSize: 25,
      maxPageSize: 100
    });

    const searchTerm = sanitizeSearchTerm(req.query?.search);
    const programFilter = sanitizeString(req.query?.programId || req.query?.program_id || '');
    const levelFilter = sanitizeString(req.query?.levelId || req.query?.level_id || '');
    // Phase 3: New filters
    const specialtyFilter = sanitizeString(req.query?.specialtyId || req.query?.specialty_id || '');
    const yearFilter = req.query?.year || req.query?.academicYear || '';
    const semesterFilter = req.query?.semester || req.query?.semesterNumber || '';

    const filters = [];
    const conditions = [];

    if (searchTerm) {
      conditions.push('(UPPER(g.code) LIKE ? OR g.name LIKE ?)');
      filters.push(`%${searchTerm.toUpperCase()}%`, `%${searchTerm}%`);
    }

    if (programFilter) {
      if (!isUuid(programFilter)) {
        throw createHttpError(400, 'Filtre programId invalide.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('g.program_id = ?');
      filters.push(programFilter);
    }

    if (levelFilter) {
      if (!isUuid(levelFilter)) {
        throw createHttpError(400, 'Filtre levelId invalide.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('g.level_id = ?');
      filters.push(levelFilter);
    }

    // Phase 3: Add new filters
    if (specialtyFilter) {
      if (!isUuid(specialtyFilter)) {
        throw createHttpError(400, 'Filtre specialtyId invalide.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('g.program_id = ?');
      filters.push(specialtyFilter);
    }

    if (yearFilter) {
      const year = parseInt(yearFilter);
      if (isNaN(year) || year < 1 || year > 5) {
        throw createHttpError(400, 'Année académique invalide (1-5).', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('g.academic_year = ?');
      filters.push(year);
    }

    if (semesterFilter) {
      const semester = parseInt(semesterFilter);
      if (isNaN(semester) || semester < 1 || semester > 2) {
        throw createHttpError(400, 'Numéro de semestre invalide (1-2).', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('g.semester_number = ?');
      filters.push(semester);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `${BASE_SELECT} ${whereClause} ORDER BY g.name ASC LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    // Count query must include JOINs if filtering by joined table columns
    const countQuery = `
      SELECT COUNT(*) AS total 
      FROM groups_tbl g
      LEFT JOIN levels l ON l.id = g.level_id
      LEFT JOIN programs p ON p.id = g.program_id
      ${whereClause}
    `;
    
    const totals = await query(countQuery, filters);

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapGroup));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des groupes.'
    });
  }
}

async function getGroupById(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de groupe invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(`${BASE_SELECT} WHERE g.id = ?`, [id]);
    if (!rows.length) {
      throw createHttpError(404, 'Groupe introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    return res.json(mapGroup(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement du groupe.'
    });
  }
}

async function createGroup(req, res) {
  try {
    const payload = validateGroupPayload(req.body);
    let createdGroup;

    await withTransaction(async (connection) => {
      let actualLevelId = payload.levelId;
      let programId = null;

      // Check if levelId is a UUID (from dynamic API) or a simple value (1, 2, 3, M1, M2)
      if (isUuid(payload.levelId)) {
        // It's a UUID - use it directly
        const [level] = await connection.execute(
          'SELECT id, program_id FROM levels WHERE id = ? FOR UPDATE',
          [payload.levelId]
        );
        if (!level.length) {
          throw createHttpError(404, 'Niveau introuvable.', {
            codeName: 'NotFoundError',
            errorType: 'not_found'
          });
        }
        programId = level[0].program_id;
      } else {
        // It's a simple value (1, 2, 3, M1, M2) - need to map it to actual level
        if (!payload.specialtyId || !isUuid(payload.specialtyId)) {
          throw createHttpError(400, 'Identifiant de spécialité requis pour créer un niveau.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }

        // Map simple values to ordinal and name
        const levelMap = {
          '1': { ordinal: 1, name: 'Licence 1' },
          '2': { ordinal: 2, name: 'Licence 2' },
          '3': { ordinal: 3, name: 'Licence 3' },
          'M1': { ordinal: 4, name: 'Master 1' },
          'M2': { ordinal: 5, name: 'Master 2' }
        };

        const levelInfo = levelMap[payload.levelId];
        if (!levelInfo) {
          throw createHttpError(400, 'Niveau invalide. Utilisez: 1, 2, 3, M1, ou M2.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }

        programId = payload.specialtyId;

        // Check if level exists for this program
        const [existingLevel] = await connection.execute(
          'SELECT id FROM levels WHERE program_id = ? AND ordinal = ? LIMIT 1 FOR UPDATE',
          [programId, levelInfo.ordinal]
        );

        if (existingLevel.length) {
          // Level exists - use it
          actualLevelId = existingLevel[0].id;
        } else {
          // Generate level code from ordinal (L1, L2, L3, etc.)
          const levelCode = `L${levelInfo.ordinal}`;
          
          // Check if level with this code exists globally (code is globally unique)
          const [existingByCode] = await connection.execute(
            'SELECT id, ordinal FROM levels WHERE code = ? LIMIT 1',
            [levelCode]
          );
          
          if (existingByCode.length) {
            // Level with this code already exists - reuse it
            actualLevelId = existingByCode[0].id;
          } else {
            // Level doesn't exist - create it
            actualLevelId = crypto.randomUUID();
            await connection.execute(
              'INSERT INTO levels (id, code, program_id, ordinal, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NOW(), NOW())',
              [actualLevelId, levelCode, programId, levelInfo.ordinal, levelInfo.name]
            );
          }
        }
      }

      // Check for duplicate code within the same program
      const [existing] = await connection.execute(
        'SELECT g.id FROM groups_tbl g JOIN levels l ON l.id = g.level_id WHERE g.code = ? AND l.program_id = ? LIMIT 1 FOR UPDATE',
        [payload.code, programId]
      );
      if (existing.length) {
        throw createHttpError(409, 'Ce code de groupe existe déjà pour cette spécialité.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const id = crypto.randomUUID();
      await connection.execute(
        `INSERT INTO groups_tbl 
         (id, level_id, code, name, program_id, academic_year, semester_number, class_number, section_id, created_at, updated_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())`,
        [id, actualLevelId, payload.code, payload.name, payload.specialtyId || null, payload.academicYear, payload.semesterNumber, payload.classNumber, payload.sectionId || null]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE g.id = ?`, [id]);
      createdGroup = rows[0];
    });

    return res.status(201).json(mapGroup(createdGroup));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création du groupe.'
    });
  }
}

async function updateGroup(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de groupe invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const payload = validateGroupPayload(req.body);
    let updatedGroup;

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM groups_tbl WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Groupe introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      let actualLevelId = payload.levelId;
      let programId = null;

      // Check if levelId is a UUID (from dynamic API) or a simple value (1, 2, 3, M1, M2)
      if (isUuid(payload.levelId)) {
        // It's a UUID - use it directly
        const [level] = await connection.execute(
          'SELECT id, program_id FROM levels WHERE id = ? FOR UPDATE',
          [payload.levelId]
        );
        if (!level.length) {
          throw createHttpError(404, 'Niveau introuvable.', {
            codeName: 'NotFoundError',
            errorType: 'not_found'
          });
        }
        programId = level[0].program_id;
      } else {
        // It's a simple value (1, 2, 3, M1, M2) - need to map it to actual level
        if (!payload.specialtyId || !isUuid(payload.specialtyId)) {
          throw createHttpError(400, 'Identifiant de spécialité requis pour mettre à jour le niveau.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }

        // Map simple values to ordinal and name
        const levelMap = {
          '1': { ordinal: 1, name: 'Licence 1' },
          '2': { ordinal: 2, name: 'Licence 2' },
          '3': { ordinal: 3, name: 'Licence 3' },
          'M1': { ordinal: 4, name: 'Master 1' },
          'M2': { ordinal: 5, name: 'Master 2' }
        };

        const levelInfo = levelMap[payload.levelId];
        if (!levelInfo) {
          throw createHttpError(400, 'Niveau invalide. Utilisez: 1, 2, 3, M1, ou M2.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }

        programId = payload.specialtyId;

        // Check if level exists for this program
        const [existingLevel] = await connection.execute(
          'SELECT id FROM levels WHERE program_id = ? AND ordinal = ? LIMIT 1 FOR UPDATE',
          [programId, levelInfo.ordinal]
        );

        if (existingLevel.length) {
          // Level exists - use it
          actualLevelId = existingLevel[0].id;
        } else {
          // Check if level with this code exists globally (code is globally unique)
          const levelCode = `L${levelInfo.ordinal}`;
          const [existingByCode] = await connection.execute(
            'SELECT id, ordinal FROM levels WHERE code = ? LIMIT 1',
            [levelCode]
          );
          
          if (existingByCode.length && existingByCode[0].ordinal === levelInfo.ordinal) {
            // Level with same code and ordinal exists - reuse it for this program
            actualLevelId = existingByCode[0].id;
            // Update to link with this program if not already
            await connection.execute(
              'UPDATE levels SET program_id = ? WHERE id = ? AND program_id IS NULL',
              [programId, actualLevelId]
            );
          } else {
            // Level doesn't exist - create it
            actualLevelId = crypto.randomUUID();
            await connection.execute(
              'INSERT IGNORE INTO levels (id, code, program_id, ordinal, name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NOW(), NOW())',
              [actualLevelId, levelCode, programId, levelInfo.ordinal, levelInfo.name]
            );
            // If INSERT IGNORE didn't insert, get the existing level
            const [recheckLevel] = await connection.execute(
              'SELECT id FROM levels WHERE code = ? LIMIT 1',
              [levelCode]
            );
            if (recheckLevel.length) {
              actualLevelId = recheckLevel[0].id;
            }
          }
        }
      }

      const [conflict] = await connection.execute(
        'SELECT g.id FROM groups_tbl g JOIN levels l ON l.id = g.level_id WHERE g.code = ? AND l.program_id = ? AND g.id <> ? LIMIT 1 FOR UPDATE',
        [payload.code, programId, id]
      );
      if (conflict.length) {
        throw createHttpError(409, 'Ce code de groupe existe déjà pour cette spécialité.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute(
        `UPDATE groups_tbl 
         SET level_id = ?, code = ?, name = ?, program_id = ?, academic_year = ?, semester_number = ?, class_number = ?, section_id = ?, updated_at = NOW() 
         WHERE id = ?`,
        [actualLevelId, payload.code, payload.name, payload.specialtyId || null, payload.academicYear, payload.semesterNumber, payload.classNumber, payload.sectionId || null, id]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE g.id = ?`, [id]);
      updatedGroup = rows[0];
    });

    return res.json(mapGroup(updatedGroup));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour du groupe.'
    });
  }
}

async function deleteGroup(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de groupe invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM groups_tbl WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Groupe introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Check for assigned students in group_students table
      const [groupStudents] = await connection.execute(
        'SELECT id FROM group_students WHERE group_id = ? LIMIT 1',
        [id]
      );
      if (groupStudents.length) {
        throw createHttpError(409, 'Impossible de supprimer le groupe : des étudiants y sont assignés.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute('DELETE FROM groups_tbl WHERE id = ?', [id]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression du groupe.'
    });
  }
}

async function getLevelsByProgram(req, res) {
  try {
    const { programId } = req.params;
    if (!isUuid(programId)) {
      throw createHttpError(400, 'Identifiant de spécialité invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(
      'SELECT id, name, ordinal FROM levels WHERE program_id = ? ORDER BY ordinal ASC',
      [programId]
    );

    return res.json(rows);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des niveaux.'
    });
  }
}

// ==================== STUDENT ASSIGNMENT FUNCTIONS ====================

// Get students assigned to a group
async function getGroupStudents(req, res) {
  try {
    const { groupId } = req.params;
    if (!isUuid(groupId)) {
      throw createHttpError(400, 'Identifiant de groupe invalide.');
    }

    const rows = await query(`
      SELECT 
        u.id,
        u.first_name,
        u.last_name,
        u.email,
        s.student_number,
        gs.joined_at as assigned_at
      FROM group_students gs
      INNER JOIN students s ON s.id = gs.student_id
      INNER JOIN users u ON u.id = s.user_id
      WHERE gs.group_id = ?
      ORDER BY u.last_name ASC, u.first_name ASC
    `, [groupId]);

    return res.json(rows.map(row => ({
      student_id: row.id,          // user_id for grades
      id: row.id,
      first_name: row.first_name,
      last_name: row.last_name,
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      student_number: row.student_number,
      assignedAt: row.assigned_at
    })));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des étudiants du groupe.'
    });
  }
}

// Get available students for assignment (students in same specialty/level without a group)
async function getAvailableStudents(req, res) {
  try {
    const { specialtyId, levelId, departmentId, programId } = req.query;

    // Build query to get students with student role, with optional filters
    let sql = `
      SELECT DISTINCT
        u.id,
        u.first_name,
        u.last_name,
        u.email,
        u.created_at,
        s.program_id,
        p.name as program_name,
        p.department_id,
        d.name as department_name
      FROM users u
      INNER JOIN user_roles ur ON ur.user_id = u.id
      INNER JOIN roles r ON r.id = ur.role_id
      INNER JOIN students s ON s.user_id = u.id
      LEFT JOIN programs p ON p.id = s.program_id
      LEFT JOIN departments d ON d.id = p.department_id
      WHERE r.code = 'student'
        AND s.id NOT IN (SELECT student_id FROM group_students)
    `;

    const params = [];

    // Add department filter if provided
    if (departmentId && isUuid(departmentId)) {
      sql += ` AND p.department_id = ?`;
      params.push(departmentId);
    }

    // Add program/specialty filter if provided
    if (programId && isUuid(programId)) {
      sql += ` AND s.program_id = ?`;
      params.push(programId);
    } else if (specialtyId && isUuid(specialtyId)) {
      sql += ` AND s.program_id = ?`;
      params.push(specialtyId);
    }

    // Add level filter if provided
    if (levelId && isUuid(levelId)) {
      sql += ` AND s.level_id = ?`;
      params.push(levelId);
    }

    sql += ` ORDER BY u.last_name ASC, u.first_name ASC`;

    const rows = await query(sql, params);

    return res.json(rows.map(row => ({
      id: row.id,
      firstName: row.first_name,
      lastName: row.last_name,
      email: row.email,
      createdAt: row.created_at,
      programId: row.program_id,
      programName: row.program_name,
      departmentId: row.department_id,
      departmentName: row.department_name
    })));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des étudiants disponibles.'
    });
  }
}

// Assign students to a group
async function assignStudents(req, res) {
  try {
    const { groupId } = req.params;
    const { studentIds } = req.body;

    if (!isUuid(groupId)) {
      throw createHttpError(400, 'Identifiant de groupe invalide.');
    }

    if (!Array.isArray(studentIds) || studentIds.length === 0) {
      throw createHttpError(400, 'La liste des étudiants est requise.');
    }

    // Validate all student IDs
    for (const studentId of studentIds) {
      if (!isUuid(studentId)) {
        throw createHttpError(400, `Identifiant étudiant invalide: ${studentId}`);
      }
    }

    let groupName = '';
    const assignedStudents = [];

    await withTransaction(async (connection) => {
      // Verify group exists and get group info
      const [groups] = await connection.execute(
        'SELECT id, name FROM groups_tbl WHERE id = ?',
        [groupId]
      );

      if (!groups.length) {
        throw createHttpError(404, 'Groupe introuvable.');
      }

      groupName = groups[0].name;

      // VALIDATION: Check that all students belong to compatible programs
      // For Tronc Commun: Allow mixing different TC programs if they're all at L1
      const placeholders = studentIds.map(() => '?').join(',');
      const [studentProgLevels] = await connection.execute(
        `SELECT DISTINCT s.program_id, s.level_id, p.name as prog_name, p.code as prog_code, l.name as level_name, l.ordinal
         FROM students s
         LEFT JOIN programs p ON s.program_id = p.id
         LEFT JOIN levels l ON s.level_id = l.id
         WHERE s.user_id IN (${placeholders})`,
        studentIds
      );

      if (studentProgLevels.length === 0) {
        throw createHttpError(400, 'Aucun étudiant trouvé avec les IDs fournis.');
      }

      // Check if all are Tronc Commun programs at same level
      const allTroncCommun = studentProgLevels.every(s => 
        s.prog_name?.includes('Tronc Commun') || s.prog_code?.startsWith('TC-')
      );
      const allSameLevel = new Set(studentProgLevels.map(s => s.level_id)).size === 1;
      
      // If not all Tronc Commun, check if students have different programs or levels
      if (!allTroncCommun && studentProgLevels.length > 1) {
        const progNames = [...new Set(studentProgLevels.map(s => s.prog_name))].join(', ');
        const levelNames = [...new Set(studentProgLevels.map(s => s.level_name))].join(', ');
        throw createHttpError(400, 
          `Impossible d'assigner des étudiants de différentes spécialités ou niveaux au même groupe. ` +
          `Spécialités détectées: ${progNames}. Niveaux détectés: ${levelNames}.`
        );
      }
      
      // For Tronc Commun, ensure same level
      if (allTroncCommun && !allSameLevel) {
        const levelNames = [...new Set(studentProgLevels.map(s => s.level_name))].join(', ');
        throw createHttpError(400, 
          `Les étudiants de Tronc Commun doivent être au même niveau. Niveaux détectés: ${levelNames}.`
        );
      }

      // Insert assignments and track successful assignments
      for (const userId of studentIds) {
        // Get the student.id from user_id
        const [studentRecord] = await connection.execute(
          'SELECT id FROM students WHERE user_id = ?',
          [userId]
        );
        
        if (studentRecord.length === 0) {
          console.warn(`No student record found for user_id: ${userId}`);
          continue;
        }
        
        const studentId = studentRecord[0].id;
        const assignmentId = crypto.randomUUID();
        
        // Use INSERT IGNORE to skip if already assigned
        const [result] = await connection.execute(
          `INSERT IGNORE INTO group_students 
           (id, group_id, student_id, joined_at, created_at) 
           VALUES (?, ?, ?, NOW(), NOW())`,
          [assignmentId, groupId, studentId]
        );

        // If row was actually inserted, add to list for notifications
        if (result.affectedRows > 0) {
          assignedStudents.push(userId); // Use userId for notifications
        }
      }
    });

    // Send notifications to newly assigned students
    if (assignedStudents.length > 0) {
      try {
        const axios = require('axios');
        const notificationsUrl = process.env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:5013';
        
        for (const studentId of assignedStudents) {
          await axios.post(`${notificationsUrl}/api/notifications`, {
            user_id: studentId,
            type: 'group_assignment',
            title: 'Assignation à un groupe',
            message: `Vous avez été assigné au groupe ${groupName}`,
            priority: 'high'
          }).catch(err => {
            console.error('Failed to send notification:', err.message);
          });
        }
      } catch (notifError) {
        console.error('Notification service error:', notifError.message);
        // Don't fail the request if notifications fail
      }
    }

    return res.status(200).json({ 
      message: 'Étudiants assignés avec succès.',
      count: studentIds.length,
      notified: assignedStudents.length
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de l\'assignation des étudiants.'
    });
  }
}

// Remove a student from a group
async function removeStudent(req, res) {
  try {
    const { groupId, studentId } = req.params;

    if (!isUuid(groupId) || !isUuid(studentId)) {
      throw createHttpError(400, 'Identifiants invalides.');
    }

    let groupName = '';

    await withTransaction(async (connection) => {
      // Get group name before deletion
      const [groups] = await connection.execute(
        'SELECT name FROM groups_tbl WHERE id = ?',
        [groupId]
      );

      if (groups.length > 0) {
        groupName = groups[0].name;
      }

      // Convert user_id to student_id since frontend sends user.id but group_students stores students.id
      const [result] = await connection.execute(
        `DELETE gs FROM group_students gs
         INNER JOIN students s ON s.id = gs.student_id
         WHERE gs.group_id = ? AND s.user_id = ?`,
        [groupId, studentId]
      );

      if (result.affectedRows === 0) {
        throw createHttpError(404, 'Assignation introuvable.');
      }
    });

    // Send notification to removed student
    if (groupName) {
      try {
        const axios = require('axios');
        const notificationsUrl = process.env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:5013';
        
        await axios.post(`${notificationsUrl}/api/notifications`, {
          user_id: studentId,
          type: 'group_removal',
          title: 'Retrait d\'un groupe',
          message: `Vous avez été retiré du groupe ${groupName}`,
          priority: 'medium'
        }).catch(err => {
          console.error('Failed to send notification:', err.message);
        });
      } catch (notifError) {
        console.error('Notification service error:', notifError.message);
        // Don't fail the request if notifications fail
      }
    }

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression de l\'étudiant du groupe.'
    });
  }
}

// Get group info for a specific student
async function getStudentGroup(req, res) {
  try {
    const { studentId } = req.params;

    if (!isUuid(studentId)) {
      throw createHttpError(400, 'Identifiant étudiant invalide.');
    }

    const rows = await query(`
      ${BASE_SELECT}
      INNER JOIN group_students gs ON gs.group_id = g.id
      WHERE gs.student_id = ?
      LIMIT 1
    `, [studentId]);

    if (!rows.length) {
      return res.json(null); // Student not assigned to any group
    }

    return res.json(mapGroup(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement du groupe de l\'étudiant.'
    });
  }
}

// Get complete class information for a student (department, specialty, group, teacher, classmates)
async function getStudentClassInfo(req, res) {
  try {
    const { studentId } = req.params;

    if (!isUuid(studentId)) {
      throw createHttpError(400, 'Identifiant étudiant invalide.');
    }

    // Get student's group assignment with complete info
    const groupRows = await query(`
      SELECT 
        g.id as group_id,
        g.name as group_name,
        g.level as group_level,
        g.section as group_section,
        g.capacity as group_capacity,
        gs.joined_at as assigned_at,
        sp.id as specialty_id,
        sp.name as specialty_name,
        sp.code as specialty_code,
        d.id as department_id,
        d.name as department_name,
        d.code as department_code,
        t.id as teacher_id,
        t.first_name as teacher_first_name,
        t.last_name as teacher_last_name,
        t.email as teacher_email
      FROM group_students gs
      INNER JOIN groups_tbl g ON g.id = gs.group_id
      LEFT JOIN specialites sp ON sp.id = g.program_id
      LEFT JOIN departements d ON d.id = sp.department_id
      LEFT JOIN users t ON t.id = g.teacher_id
      WHERE gs.student_id = ?
      LIMIT 1
    `, [studentId]);

    if (!groupRows.length) {
      return res.json({
        hasGroup: false,
        message: 'Vous n\'êtes pas encore assigné à un groupe.'
      });
    }

    const groupInfo = groupRows[0];

    // Get classmates (other students in the same group)
    const classmatesRows = await query(`
      SELECT 
        u.id,
        u.first_name,
        u.last_name,
        u.email,
        gs.joined_at as assigned_at
      FROM group_students gs
      INNER JOIN users u ON u.id = gs.student_id
      WHERE gs.group_id = ? AND gs.student_id != ?
      ORDER BY u.last_name ASC, u.first_name ASC
    `, [groupInfo.group_id, studentId]);

    // Count total students in group
    const [[{ student_count }]] = await query(`
      SELECT COUNT(*) as student_count
      FROM group_students
      WHERE group_id = ?
    `, [groupInfo.group_id]);

    return res.json({
      hasGroup: true,
      group: {
        id: groupInfo.group_id,
        name: groupInfo.group_name,
        level: groupInfo.group_level,
        section: groupInfo.group_section,
        capacity: groupInfo.group_capacity,
        studentCount: parseInt(student_count)
      },
      specialty: groupInfo.specialty_id ? {
        id: groupInfo.specialty_id,
        name: groupInfo.specialty_name,
        code: groupInfo.specialty_code
      } : null,
      department: groupInfo.department_id ? {
        id: groupInfo.department_id,
        name: groupInfo.department_name,
        code: groupInfo.department_code
      } : null,
      teacher: groupInfo.teacher_id ? {
        id: groupInfo.teacher_id,
        firstName: groupInfo.teacher_first_name,
        lastName: groupInfo.teacher_last_name,
        email: groupInfo.teacher_email
      } : null,
      assignedAt: groupInfo.assigned_at,
      classmates: classmatesRows.map(row => ({
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        email: row.email,
        joinedAt: row.assigned_at
      }))
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des informations de classe.'
    });
  }
}

async function generateGroupCode(req, res) {
  try {
    const { programId, levelId, programCode, levelOrdinal } = req.body;

    // Validate: either programId+levelId OR programCode+levelOrdinal
    let actualProgramCode = programCode;
    let actualLevelOrdinal = levelOrdinal;

    if (programId && levelId) {
      // Lookup program code and level ordinal
      if (!isUuid(programId) || !isUuid(levelId)) {
        throw createHttpError(400, 'Identifiants de programme et niveau invalides.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }

      const programs = await query(
        'SELECT code FROM programs WHERE id = ?',
        [programId]
      );

      if (!programs.length) {
        throw createHttpError(404, 'Programme introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      actualProgramCode = programs[0].code;

      const levels = await query(
        'SELECT ordinal FROM levels WHERE id = ?',
        [levelId]
      );

      if (!levels.length) {
        throw createHttpError(404, 'Niveau introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      actualLevelOrdinal = levels[0].ordinal;
    } else if (!actualProgramCode || !actualLevelOrdinal) {
      throw createHttpError(400, 'Fournissez soit (programId+levelId) soit (programCode+levelOrdinal).', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Get next section letter for this program+level combination
    const codeGenerator = new CodeGeneratorService(query);
    const sectionLetter = await codeGenerator.getNextSectionLetter(programId, levelId);

    // Generate code
    const code = await codeGenerator.generateGroupCode(
      actualProgramCode,
      actualLevelOrdinal,
      sectionLetter
    );

    return res.json({
      success: true,
      code,
      sectionLetter,
      message: 'Code de groupe généré avec succès.',
      format: FORMAT_DESCRIPTIONS.GROUP_CODE
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la génération du code de groupe.'
    });
  }
}

module.exports = {
  getAllGroupes,
  getGroupById,
  createGroup,
  updateGroup,
  deleteGroup,
  generateGroupCode,
  getLevelsByProgram,
  // Student assignment
  getGroupStudents,
  getAvailableStudents,
  assignStudents,
  removeStudent,
  getStudentGroup,
  getStudentClassInfo
};
