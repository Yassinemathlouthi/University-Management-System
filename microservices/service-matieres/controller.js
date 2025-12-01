// Service Matières - Controller (MySQL - subjects table)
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

const SERVICE_NAME = 'matieres';
const CODE_REGEX = /^[A-Z0-9-]{2,12}$/;

const BASE_SELECT = `
  SELECT
    s.id,
    s.code,
    s.name,
    s.credits,
    s.department_id,
    s.created_at,
    s.updated_at,
    d.code AS department_code,
    d.name AS department_name
  FROM subjects s
  LEFT JOIN departments d ON d.id = s.department_id
`;

function mapMatiere(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    credits: row.credits,
    department_id: row.department_id,
    department_code: row.department_code,
    department_name: row.department_name,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateMatierePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw createHttpError(400, 'Le corps de la requête doit être un objet JSON.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const code = sanitizeString(payload.code).toUpperCase();
  const validation = validateCodeFormat(code, 'SUBJECT_CODE');
  if (!validation.valid) {
    throw createHttpError(400, validation.message + ' Format attendu: ' + FORMAT_DESCRIPTIONS.SUBJECT_CODE, {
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

  const credits = Number(payload.credits);
  if (!Number.isFinite(credits) || credits < 0 || credits > 30) {
    throw createHttpError(400, 'Les crédits doivent être un nombre entre 0 et 30.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const departmentId = sanitizeString(payload.departmentId || payload.department_id);
  if (!isUuid(departmentId)) {
    throw createHttpError(400, 'Identifiant de département invalide.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  return { code, name, credits, departmentId };
}

async function getAllMatieres(req, res) {
  try {
    const { page, pageSize, offset } = parsePaginationParams(req.query, {
      defaultPageSize: 25,
      maxPageSize: 100
    });

    const searchTerm = sanitizeSearchTerm(req.query?.search);
    const departmentFilter = sanitizeString(req.query?.departmentId || req.query?.department_id || '');

    const filters = [];
    const conditions = [];

    if (searchTerm) {
      conditions.push('(UPPER(s.code) LIKE ? OR s.name LIKE ?)');
      filters.push(`%${searchTerm.toUpperCase()}%`, `%${searchTerm}%`);
    }

    if (departmentFilter) {
      if (!isUuid(departmentFilter)) {
        throw createHttpError(400, 'Filtre departmentId invalide.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('s.department_id = ?');
      filters.push(departmentFilter);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `${BASE_SELECT} ${whereClause} ORDER BY s.name ASC LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total FROM subjects s ${whereClause}`,
      filters
    );

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapMatiere));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des matières.'
    });
  }
}

async function getMatiereById(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de matière invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(`${BASE_SELECT} WHERE s.id = ?`, [id]);
    if (!rows.length) {
      throw createHttpError(404, 'Matière introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    return res.json(mapMatiere(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement de la matière.'
    });
  }
}

async function createMatiere(req, res) {
  try {
    const payload = validateMatierePayload(req.body);
    let createdSubject;

    await withTransaction(async (connection) => {
      const [dept] = await connection.execute(
        'SELECT id FROM departments WHERE id = ? FOR UPDATE',
        [payload.departmentId]
      );
      if (!dept.length) {
        throw createHttpError(404, 'Département introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [existing] = await connection.execute(
        'SELECT id FROM subjects WHERE code = ? LIMIT 1 FOR UPDATE',
        [payload.code]
      );
      if (existing.length) {
        throw createHttpError(409, 'Ce code de matière existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const id = crypto.randomUUID();
      await connection.execute(
        `INSERT INTO subjects
          (id, department_id, code, name, credits, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, NOW(), NOW())`,
        [id, payload.departmentId, payload.code, payload.name, payload.credits]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE s.id = ?`, [id]);
      createdSubject = rows[0];
    });

    return res.status(201).json(mapMatiere(createdSubject));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création de la matière.'
    });
  }
}

async function updateMatiere(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de matière invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const payload = validateMatierePayload(req.body);
    let updatedSubject;

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM subjects WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Matière introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [dept] = await connection.execute(
        'SELECT id FROM departments WHERE id = ? FOR UPDATE',
        [payload.departmentId]
      );
      if (!dept.length) {
        throw createHttpError(404, 'Département introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [conflict] = await connection.execute(
        'SELECT id FROM subjects WHERE code = ? AND id <> ? LIMIT 1 FOR UPDATE',
        [payload.code, id]
      );
      if (conflict.length) {
        throw createHttpError(409, 'Ce code de matière existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute(
        `UPDATE subjects
         SET department_id = ?, code = ?, name = ?, credits = ?, updated_at = NOW()
         WHERE id = ?`,
        [payload.departmentId, payload.code, payload.name, payload.credits, id]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE s.id = ?`, [id]);
      updatedSubject = rows[0];
    });

    return res.json(mapMatiere(updatedSubject));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour de la matière.'
    });
  }
}

async function deleteMatiere(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de matière invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM subjects WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Matière introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Check for course sections (main teaching assignments)
      const [courseSections] = await connection.execute(
        'SELECT id FROM course_sections WHERE subject_id = ? LIMIT 1',
        [id]
      );
      if (courseSections.length) {
        throw createHttpError(409, 'Impossible de supprimer la matière : des sections de cours y sont rattachées.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Check for teacher subject assignments
      const [teacherSubjects] = await connection.execute(
        'SELECT id FROM teacher_subjects WHERE subject_id = ? LIMIT 1',
        [id]
      );
      if (teacherSubjects.length) {
        throw createHttpError(409, 'Impossible de supprimer la matière : des enseignants y sont assignés.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Check for makeup requests
      const [makeupRequests] = await connection.execute(
        'SELECT id FROM makeup_requests WHERE subject_id = ? LIMIT 1',
        [id]
      );
      if (makeupRequests.length) {
        throw createHttpError(409, 'Impossible de supprimer la matière : des demandes de rattrapage y sont rattachées.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Delete absence rules (these should cascade but do it explicitly for safety)
      await connection.execute('DELETE FROM absence_rules WHERE subject_id = ?', [id]);
      
      // Finally delete the subject
      await connection.execute('DELETE FROM subjects WHERE id = ?', [id]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression de la matière.'
    });
  }
}

async function generateMatiereCode(req, res) {
  try {
    const { name, departmentId } = req.body;
    
    if (!name || typeof name !== 'string' || name.trim().length < 3) {
      throw createHttpError(400, 'Le nom de la matière est requis (minimum 3 caractères).', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    if (!departmentId || !isUuid(departmentId)) {
      throw createHttpError(400, 'Identifiant de département valide requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    let generatedCode;
    await withTransaction(async (connection) => {
      // Get department code
      const [dept] = await connection.execute(
        'SELECT code FROM departments WHERE id = ? LIMIT 1',
        [departmentId]
      );
      
      if (!dept.length) {
        throw createHttpError(404, 'Département introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const departmentCode = dept[0].code;
      const codeGenerator = new CodeGeneratorService(connection);
      generatedCode = await codeGenerator.generateSubjectCode(
        departmentCode, 
        name.trim()
      );
    });

    return res.json({
      success: true,
      code: generatedCode,
      message: `Code généré automatiquement: ${generatedCode}`,
      format: FORMAT_DESCRIPTIONS.SUBJECT_CODE
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la génération du code.'
    });
  }
}

module.exports = {
  getAllMatieres,
  getMatiereById,
  createMatiere,
  updateMatiere,
  deleteMatiere,
  generateMatiereCode
};
