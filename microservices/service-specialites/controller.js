// Service Spécialités - Controller (MySQL - programs table)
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

const SERVICE_NAME = 'specialites';
const CODE_REGEX = /^[A-Z0-9-]{2,12}$/;

const BASE_SELECT = `
  SELECT
    p.id,
    p.code,
    p.name,
    p.department_id,
    p.description,
    p.is_tronc_commun,
    p.created_at,
    p.updated_at,
    d.code AS department_code,
    d.name AS department_name
  FROM programs p
  LEFT JOIN departments d ON d.id = p.department_id
`;

function mapSpecialite(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    department_id: row.department_id,
    description: row.description || null,
    is_tronc_commun: row.is_tronc_commun || false,
    department_code: row.department_code,
    department_name: row.department_name,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateSpecialitePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw createHttpError(400, 'Le corps de la requête doit être un objet JSON.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const code = sanitizeString(payload.code).toUpperCase();
  const validation = validateCodeFormat(code, 'PROGRAM_CODE');
  if (!validation.valid) {
    throw createHttpError(400, validation.message + ' Format attendu: ' + FORMAT_DESCRIPTIONS.PROGRAM_CODE, {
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

  const departmentId = sanitizeString(payload.departmentId || payload.department_id);
  if (!isUuid(departmentId)) {
    throw createHttpError(400, 'Identifiant de département invalide.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const description = payload.description ? sanitizeString(payload.description) : null;
  if (description && description.length > 500) {
    throw createHttpError(400, 'La description ne peut pas dépasser 500 caractères.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  return { code, name, departmentId, description };
}

async function getAllSpecialites(req, res) {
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
      conditions.push('(UPPER(p.code) LIKE ? OR p.name LIKE ?)');
      filters.push(`%${searchTerm.toUpperCase()}%`, `%${searchTerm}%`);
    }

    if (departmentFilter) {
      if (!isUuid(departmentFilter)) {
        throw createHttpError(400, 'Filtre departmentId invalide.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('p.department_id = ?');
      filters.push(departmentFilter);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `${BASE_SELECT} ${whereClause} ORDER BY p.name ASC LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total FROM programs p ${whereClause}`,
      filters
    );

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapSpecialite));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des spécialités.'
    });
  }
}

async function getSpecialiteById(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de spécialité invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(`${BASE_SELECT} WHERE p.id = ?`, [id]);
    if (!rows.length) {
      throw createHttpError(404, 'Spécialité introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    return res.json(mapSpecialite(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement de la spécialité.'
    });
  }
}

async function createSpecialite(req, res) {
  try {
    const payload = validateSpecialitePayload(req.body);
    let createdProgram;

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
        'SELECT id FROM programs WHERE code = ? LIMIT 1 FOR UPDATE',
        [payload.code]
      );
      if (existing.length) {
        throw createHttpError(409, 'Ce code de spécialité existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const id = crypto.randomUUID();
      await connection.execute(
        'INSERT INTO programs (id, department_id, code, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NOW(), NOW())',
        [id, payload.departmentId, payload.code, payload.name, payload.description]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE p.id = ?`, [id]);
      createdProgram = rows[0];
    });

    return res.status(201).json(mapSpecialite(createdProgram));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création de la spécialité.'
    });
  }
}

async function updateSpecialite(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de spécialité invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const payload = validateSpecialitePayload(req.body);
    let updatedProgram;

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM programs WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Spécialité introuvable.', {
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
        'SELECT id FROM programs WHERE code = ? AND id <> ? LIMIT 1 FOR UPDATE',
        [payload.code, id]
      );
      if (conflict.length) {
        throw createHttpError(409, 'Ce code de spécialité existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute(
        'UPDATE programs SET code = ?, name = ?, department_id = ?, description = ?, updated_at = NOW() WHERE id = ?',
        [payload.code, payload.name, payload.departmentId, payload.description, id]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE p.id = ?`, [id]);
      updatedProgram = rows[0];
    });

    return res.json(mapSpecialite(updatedProgram));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour de la spécialité.'
    });
  }
}

async function deleteSpecialite(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de spécialité invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM programs WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Spécialité introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [levels] = await connection.execute(
        'SELECT id FROM levels WHERE program_id = ? LIMIT 1',
        [id]
      );
      if (levels.length) {
        throw createHttpError(409, 'Impossible de supprimer la spécialité : des niveaux y sont rattachés.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute('DELETE FROM programs WHERE id = ?', [id]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression de la spécialité.'
    });
  }
}

async function generateSpecialiteCode(req, res) {
  try {
    const { name, departmentId, isTroncCommun } = req.body;
    
    if (!name || typeof name !== 'string' || name.trim().length < 3) {
      throw createHttpError(400, 'Le nom de la spécialité est requis (minimum 3 caractères).', {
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
      generatedCode = await codeGenerator.generateProgramCode(
        departmentCode, 
        name.trim(), 
        isTroncCommun || false
      );
    });

    return res.json({
      success: true,
      code: generatedCode,
      message: `Code généré automatiquement: ${generatedCode}`,
      format: FORMAT_DESCRIPTIONS.PROGRAM_CODE
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la génération du code.'
    });
  }
}

module.exports = {
  getAllSpecialites,
  getSpecialiteById,
  createSpecialite,
  updateSpecialite,
  deleteSpecialite,
  generateSpecialiteCode
};
