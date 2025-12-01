// Service Départements - Controller (MySQL - departments table)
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

const SERVICE_NAME = 'departements';
const CODE_REGEX = /^[A-Z0-9-]{2,10}$/;
const BASE_SELECT = 'SELECT id, code, name, description, created_at, updated_at FROM departments';

function mapDepartment(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description || null,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateDepartmentPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw createHttpError(400, 'Le corps de la requête doit être un objet JSON.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const code = sanitizeString(payload.code).toUpperCase();
  const validation = validateCodeFormat(code, 'DEPARTMENT_CODE');
  if (!validation.valid) {
    throw createHttpError(400, validation.message + ' Format attendu: ' + FORMAT_DESCRIPTIONS.DEPARTMENT_CODE, {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const name = sanitizeString(payload.name);
  if (name.length < 3 || name.length > 120) {
    throw createHttpError(400, 'Le nom doit contenir entre 3 et 120 caractères.', {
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

  return { code, name, description };
}

async function getAllDepartments(req, res) {
  try {
    const { page, pageSize, offset } = parsePaginationParams(req.query, {
      defaultPageSize: 25,
      maxPageSize: 100
    });
    const searchTerm = sanitizeSearchTerm(req.query?.search);

    const filters = [];
    let whereClause = '';
    if (searchTerm) {
      whereClause = 'WHERE UPPER(code) LIKE ? OR name LIKE ?';
      filters.push(`%${searchTerm.toUpperCase()}%`, `%${searchTerm}%`);
    }

    const rows = await query(
      `${BASE_SELECT} ${whereClause} ORDER BY name ASC LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total FROM departments ${whereClause}`,
      filters
    );

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapDepartment));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des départements.'
    });
  }
}

async function getDepartmentById(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de département invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(`${BASE_SELECT} WHERE id = ?`, [id]);
    if (!rows.length) {
      throw createHttpError(404, 'Département introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    return res.json(mapDepartment(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement du département.'
    });
  }
}

async function createDepartment(req, res) {
  try {
    const payload = validateDepartmentPayload(req.body);
    let created;

    await withTransaction(async (connection) => {
      const [existing] = await connection.execute(
        'SELECT id FROM departments WHERE code = ? LIMIT 1 FOR UPDATE',
        [payload.code]
      );
      if (existing.length) {
        throw createHttpError(409, 'Ce code de département existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const id = crypto.randomUUID();
      await connection.execute(
        'INSERT INTO departments (id, code, name, description, created_at, updated_at) VALUES (?, ?, ?, ?, NOW(), NOW())',
        [id, payload.code, payload.name, payload.description]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE id = ?`, [id]);
      created = rows[0];
    });

    return res.status(201).json(mapDepartment(created));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création du département.'
    });
  }
}

async function updateDepartment(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de département invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const payload = validateDepartmentPayload(req.body);
    let updated;

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM departments WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Département introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [conflict] = await connection.execute(
        'SELECT id FROM departments WHERE code = ? AND id <> ? LIMIT 1 FOR UPDATE',
        [payload.code, id]
      );
      if (conflict.length) {
        throw createHttpError(409, 'Ce code de département existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute(
        'UPDATE departments SET code = ?, name = ?, description = ?, updated_at = NOW() WHERE id = ?',
        [payload.code, payload.name, payload.description, id]
      );

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE id = ?`, [id]);
      updated = rows[0];
    });

    return res.json(mapDepartment(updated));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour du département.'
    });
  }
}

async function deleteDepartment(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de département invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM departments WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Département introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [programs] = await connection.execute(
        'SELECT id FROM programs WHERE department_id = ? LIMIT 1',
        [id]
      );
      if (programs.length) {
        throw createHttpError(409, 'Impossible de supprimer le département : des spécialités y sont rattachées.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const [rooms] = await connection.execute(
        'SELECT id FROM rooms WHERE department_id = ? LIMIT 1',
        [id]
      );
      if (rooms.length) {
        throw createHttpError(409, 'Impossible de supprimer le département : des salles y sont rattachées.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute('DELETE FROM departments WHERE id = ?', [id]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression du département.'
    });
  }
}

async function generateDepartmentCode(req, res) {
  try {
    const { name } = req.body;
    
    if (!name || typeof name !== 'string' || name.trim().length < 3) {
      throw createHttpError(400, 'Le nom du département est requis (minimum 3 caractères).', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    let generatedCode;
    await withTransaction(async (connection) => {
      const codeGenerator = new CodeGeneratorService(connection);
      generatedCode = await codeGenerator.generateDepartmentCode(name.trim());
    });

    return res.json({
      success: true,
      code: generatedCode,
      message: `Code généré automatiquement: ${generatedCode}`,
      format: FORMAT_DESCRIPTIONS.DEPARTMENT_CODE
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la génération du code.'
    });
  }
}

module.exports = {
  getAllDepartments,
  getDepartmentById,
  createDepartment,
  updateDepartment,
  deleteDepartment,
  generateDepartmentCode
};
