// Service Roles - Controller
const crypto = require('crypto');
const axios = require('axios');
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

const SERVICE_NAME = 'roles';
const CODE_REGEX = /^[a-z0-9_:-]{3,40}$/;
const NOTIFICATIONS_SERVICE_URL = process.env.NOTIFICATIONS_SERVICE_URL || 'http://localhost:5013';

const BASE_ROLE_SELECT = `
  SELECT
    r.id,
    r.code,
    r.name,
    r.description,
    r.is_system,
    r.created_at,
    r.updated_at,
    GROUP_CONCAT(DISTINCT rp.permission_code) AS permission_codes,
    COUNT(DISTINCT ur.user_id) AS user_count
  FROM roles r
  LEFT JOIN role_permissions rp ON rp.role_id = r.id
  LEFT JOIN user_roles ur ON ur.role_id = r.id
`;

function mapRole(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    is_system: !!row.is_system,
    permissions: row.permission_codes ? row.permission_codes.split(',').filter(Boolean) : [],
    user_count: parseInt(row.user_count) || 0,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateRolePayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw createHttpError(400, 'Le corps de la requête doit être un objet JSON.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const code = sanitizeString(payload.code).toLowerCase();
  if (!CODE_REGEX.test(code)) {
    throw createHttpError(400, 'Le code rôle doit contenir 3 à 40 caractères minuscules (lettres, chiffres, _ : -).', {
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

  const description = sanitizeString(payload.description || '');
  if (description.length > 500) {
    throw createHttpError(400, 'La description ne peut dépasser 500 caractères.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const permissions = Array.isArray(payload.permissions)
    ? payload.permissions.map((perm) => sanitizeString(perm).toLowerCase()).filter(Boolean)
    : [];

  return { code, name, description, permissions };
}

async function listRoles(req, res) {
  try {
    const { page, pageSize, offset } = parsePaginationParams(req.query, {
      defaultPageSize: 25,
      maxPageSize: 100
    });
    const searchTerm = sanitizeSearchTerm(req.query?.search);

    const filters = [];
    const conditions = [];

    if (searchTerm) {
      conditions.push('(LOWER(r.code) LIKE ? OR r.name LIKE ?)');
      const likeTerm = `%${searchTerm.toLowerCase()}%`;
      filters.push(likeTerm, `%${searchTerm}%`);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `${BASE_ROLE_SELECT} ${whereClause} GROUP BY r.id ORDER BY r.is_system DESC, r.name ASC LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total FROM roles r ${whereClause}`,
      filters
    );

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapRole));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des rôles.'
    });
  }
}

async function getRoleById(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de rôle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(`${BASE_ROLE_SELECT} WHERE r.id = ? GROUP BY r.id`, [id]);
    if (!rows.length) {
      throw createHttpError(404, 'Rôle introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    return res.json(mapRole(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement du rôle.'
    });
  }
}

async function createRole(req, res) {
  try {
    const payload = validateRolePayload(req.body);
    let createdRole;

    await withTransaction(async (connection) => {
      const [existing] = await connection.execute(
        'SELECT id FROM roles WHERE code = ? LIMIT 1 FOR UPDATE',
        [payload.code]
      );
      if (existing.length) {
        throw createHttpError(409, 'Ce code de rôle existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const roleId = crypto.randomUUID();
      await connection.execute(
        'INSERT INTO roles (id, code, name, description, is_system, created_at, updated_at) VALUES (?, ?, ?, ?, 0, NOW(), NOW())',
        [roleId, payload.code, payload.name, payload.description || null]
      );

      if (payload.permissions.length) {
        const values = payload.permissions.map((permission) => [crypto.randomUUID(), roleId, permission]);
        await connection.query(
          'INSERT INTO role_permissions (id, role_id, permission_code) VALUES ? ON DUPLICATE KEY UPDATE permission_code = VALUES(permission_code)',
          [values]
        );
      }

      const [rows] = await connection.execute(`${BASE_ROLE_SELECT} WHERE r.id = ? GROUP BY r.id`, [roleId]);
      createdRole = rows[0];
    });

    return res.status(201).json(mapRole(createdRole));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création du rôle.'
    });
  }
}

async function updateRole(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de rôle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const payload = validateRolePayload(req.body);
    let updatedRole;

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id, is_system FROM roles WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Rôle introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Allow modification of system roles - only check for code conflicts
      const [conflict] = await connection.execute(
        'SELECT id FROM roles WHERE code = ? AND id <> ? LIMIT 1 FOR UPDATE',
        [payload.code, id]
      );
      if (conflict.length) {
        throw createHttpError(409, 'Ce code de rôle existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute(
        'UPDATE roles SET code = ?, name = ?, description = ?, updated_at = NOW() WHERE id = ?',
        [payload.code, payload.name, payload.description || null, id]
      );

      await connection.execute('DELETE FROM role_permissions WHERE role_id = ?', [id]);
      if (payload.permissions.length) {
        const values = payload.permissions.map((permission) => [crypto.randomUUID(), id, permission]);
        await connection.query(
          'INSERT INTO role_permissions (id, role_id, permission_code) VALUES ?',
          [values]
        );
      }

      const [rows] = await connection.execute(`${BASE_ROLE_SELECT} WHERE r.id = ? GROUP BY r.id`, [id]);
      updatedRole = rows[0];
    });

    return res.json(mapRole(updatedRole));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour du rôle.'
    });
  }
}

async function deleteRole(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de rôle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id, is_system FROM roles WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Rôle introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      if (current[0].is_system) {
        throw createHttpError(403, 'Impossible de supprimer un rôle système.', {
          codeName: 'ForbiddenError',
          errorType: 'forbidden'
        });
      }

      const [assignments] = await connection.execute(
        'SELECT id FROM user_roles WHERE role_id = ? LIMIT 1',
        [id]
      );
      if (assignments.length) {
        throw createHttpError(409, 'Impossible de supprimer le rôle : des utilisateurs y sont assignés.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Delete role permissions first (or rely on CASCADE if FK exists)
      // Try to delete from role_permissions if table exists
      try {
        await connection.execute('DELETE FROM role_permissions WHERE role_id = ?', [id]);
      } catch (err) {
        // Table might not exist, that's ok - CASCADE will handle it
        console.log('Note: role_permissions cleanup skipped:', err.code);
      }
      
      await connection.execute('DELETE FROM roles WHERE id = ?', [id]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression du rôle.'
    });
  }
}

async function listUsers(req, res) {
  try {
    const searchTerm = sanitizeSearchTerm(req.query?.search);
    const roleFilter = req.query?.role; // New: filter by role

    const filters = [];
    const conditions = [];

    if (searchTerm) {
      conditions.push('(LOWER(u.email) LIKE ? OR LOWER(u.first_name) LIKE ? OR LOWER(u.last_name) LIKE ?)');
      const likeTerm = `%${searchTerm.toLowerCase()}%`;
      filters.push(likeTerm, likeTerm, likeTerm);
    }

    // Add role filter support
    if (roleFilter && roleFilter !== 'all') {
      conditions.push('r.code = ?');
      filters.push(roleFilter);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `SELECT
         u.id,
         u.email,
         u.first_name,
         u.last_name,
         u.phone,
         u.is_active,
         u.created_at,
         GROUP_CONCAT(DISTINCT r.code ORDER BY r.code) AS role_codes,
         GROUP_CONCAT(DISTINCT r.name ORDER BY r.code) AS role_names,
         GROUP_CONCAT(DISTINCT r.id ORDER BY r.code) AS role_ids,
         t.teacher_number,
         s.student_number
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       LEFT JOIN teachers t ON t.user_id = u.id
       LEFT JOIN students s ON s.user_id = u.id
       ${whereClause}
       GROUP BY u.id
       ORDER BY u.created_at DESC`,
      filters
    );

    return res.json(rows.map((row) => ({
      id: row.id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      phone: row.phone,
      teacher_number: row.teacher_number,
      student_number: row.student_number,
      is_active: !!row.is_active,
      created_at: row.created_at,
      role_codes: row.role_codes ? row.role_codes.split(',').filter(Boolean) : [],
      role_names: row.role_names ? row.role_names.split(',').filter(Boolean) : [],
      role_ids: row.role_ids ? row.role_ids.split(',').filter(Boolean) : []
    })));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des utilisateurs.'
    });
  }
}

async function getUserRoles(req, res) {
  try {
    const { userId } = req.params;
    ensureUuid(userId);

    const rows = await query(
      `SELECT
         u.id,
         u.email,
         u.first_name,
         u.last_name,
         u.is_active,
         GROUP_CONCAT(DISTINCT r.id) AS role_ids,
         GROUP_CONCAT(DISTINCT r.code) AS role_codes,
         GROUP_CONCAT(DISTINCT r.name) AS role_names
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.id = ?
       GROUP BY u.id`,
      [userId]
    );

    if (!rows.length) {
      throw createHttpError(404, 'Utilisateur introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    const user = rows[0];
    return res.json({
      user_id: user.id,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      is_active: !!user.is_active,
      roles: user.role_ids ? user.role_ids.split(',').map((id, index) => ({
        id,
        code: user.role_codes.split(',')[index],
        name: user.role_names.split(',')[index]
      })) : []
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des rôles de l\'utilisateur.'
    });
  }
}

async function assignRolesToUser(req, res) {
  try {
    const { userId } = req.params;
    ensureUuid(userId);

    const roleIds = Array.isArray(req.body?.roleIds)
      ? req.body.roleIds.map((roleId) => ensureUuid(roleId))
      : [];

    let updatedUser;

    await withTransaction(async (connection) => {
      const [user] = await connection.execute('SELECT id FROM users WHERE id = ? FOR UPDATE', [userId]);
      if (!user.length) {
        throw createHttpError(404, 'Utilisateur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      if (roleIds.length) {
        const placeholders = roleIds.map(() => '?').join(',');
        const [existingRoles] = await connection.execute(
          `SELECT id FROM roles WHERE id IN (${placeholders})`,
          roleIds
        );
        if (existingRoles.length !== roleIds.length) {
          throw createHttpError(400, 'Un ou plusieurs rôles sont invalides.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }
      }

      await connection.execute('DELETE FROM user_roles WHERE user_id = ?', [userId]);
      if (roleIds.length) {
        const values = roleIds.map((roleId) => [crypto.randomUUID(), userId, roleId]);
        await connection.query(
          'INSERT INTO user_roles (id, user_id, role_id) VALUES ?',
          [values]
        );
      }

      const [rows] = await connection.execute(
        `SELECT
           u.id,
           u.email,
           u.first_name,
           u.last_name,
           u.is_active,
           GROUP_CONCAT(DISTINCT r.code) AS role_codes,
           GROUP_CONCAT(DISTINCT r.name) AS role_names
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = ?
         GROUP BY u.id`,
        [userId]
      );

      updatedUser = rows[0];
    });

    return res.json({
      id: updatedUser.id,
      email: updatedUser.email,
      first_name: updatedUser.first_name,
      last_name: updatedUser.last_name,
      is_active: !!updatedUser.is_active,
      role_codes: updatedUser.role_codes ? updatedUser.role_codes.split(',').filter(Boolean) : [],
      role_names: updatedUser.role_names ? updatedUser.role_names.split(',').filter(Boolean) : []
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de l\'attribution des rôles à l\'utilisateur.'
    });
  }
}

/**
 * Add a single role to user (without removing existing roles)
 * POST /api/users/:userId/roles/add
 */
async function addRoleToUser(req, res) {
  try {
    const { userId } = req.params;
    const { roleId } = req.body;
    
    ensureUuid(userId);
    ensureUuid(roleId);

    let updatedUser;

    await withTransaction(async (connection) => {
      // Check if user exists
      const [user] = await connection.execute('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user.length) {
        throw createHttpError(404, 'Utilisateur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Check if role exists
      const [role] = await connection.execute('SELECT id FROM roles WHERE id = ?', [roleId]);
      if (!role.length) {
        throw createHttpError(404, 'Rôle introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Check if user already has this role
      const [existing] = await connection.execute(
        'SELECT id FROM user_roles WHERE user_id = ? AND role_id = ?',
        [userId, roleId]
      );

      if (existing.length === 0) {
        // Add the role
        const id = crypto.randomUUID();
        await connection.execute(
          'INSERT INTO user_roles (id, user_id, role_id) VALUES (?, ?, ?)',
          [id, userId, roleId]
        );
      }

      // Get updated user with all roles
      const [rows] = await connection.execute(
        `SELECT
           u.id,
           u.email,
           u.first_name,
           u.last_name,
           u.is_active,
           GROUP_CONCAT(DISTINCT r.code ORDER BY r.code) AS role_codes,
           GROUP_CONCAT(DISTINCT r.name ORDER BY r.code) AS role_names,
           GROUP_CONCAT(DISTINCT r.id ORDER BY r.code) AS role_ids
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = ?
         GROUP BY u.id`,
        [userId]
      );

      updatedUser = rows[0];
    });

    return res.json({
      id: updatedUser.id,
      email: updatedUser.email,
      first_name: updatedUser.first_name,
      last_name: updatedUser.last_name,
      is_active: !!updatedUser.is_active,
      role_codes: updatedUser.role_codes ? updatedUser.role_codes.split(',').filter(Boolean) : [],
      role_names: updatedUser.role_names ? updatedUser.role_names.split(',').filter(Boolean) : [],
      role_ids: updatedUser.role_ids ? updatedUser.role_ids.split(',').filter(Boolean) : []
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de l\'ajout du rôle à l\'utilisateur.'
    });
  }
}

/**
 * Remove a single role from user
 * DELETE /api/users/:userId/roles/:roleId
 */
async function removeRoleFromUser(req, res) {
  try {
    const { userId, roleId } = req.params;
    
    ensureUuid(userId);
    ensureUuid(roleId);

    let updatedUser;

    await withTransaction(async (connection) => {
      // Check if user exists
      const [user] = await connection.execute('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user.length) {
        throw createHttpError(404, 'Utilisateur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Remove the role
      await connection.execute(
        'DELETE FROM user_roles WHERE user_id = ? AND role_id = ?',
        [userId, roleId]
      );

      // Get updated user with remaining roles
      const [rows] = await connection.execute(
        `SELECT
           u.id,
           u.email,
           u.first_name,
           u.last_name,
           u.is_active,
           GROUP_CONCAT(DISTINCT r.code ORDER BY r.code) AS role_codes,
           GROUP_CONCAT(DISTINCT r.name ORDER BY r.code) AS role_names,
           GROUP_CONCAT(DISTINCT r.id ORDER BY r.code) AS role_ids
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = ?
         GROUP BY u.id`,
        [userId]
      );

      updatedUser = rows[0];
    });

    return res.json({
      id: updatedUser.id,
      email: updatedUser.email,
      first_name: updatedUser.first_name,
      last_name: updatedUser.last_name,
      is_active: !!updatedUser.is_active,
      role_codes: updatedUser.role_codes ? updatedUser.role_codes.split(',').filter(Boolean) : [],
      role_names: updatedUser.role_names ? updatedUser.role_names.split(',').filter(Boolean) : [],
      role_ids: updatedUser.role_ids ? updatedUser.role_ids.split(',').filter(Boolean) : []
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression du rôle de l\'utilisateur.'
    });
  }
}

async function listDirectors(req, res) {
  try {
    const rows = await query(
      `SELECT
         dd.id,
         dd.user_id,
         dd.department_id,
         u.email,
         u.first_name,
         u.last_name,
         d.name AS department_name,
         d.code AS department_code,
         dd.created_at
       FROM department_directors dd
       INNER JOIN users u ON u.id = dd.user_id
       INNER JOIN departments d ON d.id = dd.department_id
       ORDER BY d.name, u.last_name, u.first_name`
    );

    return res.json(rows.map((row) => ({
      id: row.id,
      user_id: row.user_id,
      department_id: row.department_id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      department_name: row.department_name,
      department_code: row.department_code,
      created_at: row.created_at
    })));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des directeurs.'
    });
  }
}

async function checkDirectorAccess(req, res) {
  try {
    const { departmentId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      throw createHttpError(401, 'Non authentifié.', {
        codeName: 'UnauthorizedError',
        errorType: 'unauthorized'
      });
    }

    ensureUuid(departmentId);

    const rows = await query(
      'SELECT id FROM department_directors WHERE user_id = ? AND department_id = ? LIMIT 1',
      [userId, departmentId]
    );

    return res.json({ isDirector: rows.length > 0 });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la vérification du directeur.'
    });
  }
}

async function getMyDepartments(req, res) {
  try {
    const userId = req.user?.id;

    if (!userId) {
      throw createHttpError(401, 'Non authentifié.', {
        codeName: 'UnauthorizedError',
        errorType: 'unauthorized'
      });
    }

    const rows = await query(
      `SELECT
         d.id,
         d.code,
         d.name,
         dd.created_at AS director_since
       FROM department_directors dd
       INNER JOIN departments d ON d.id = dd.department_id
       WHERE dd.user_id = ?
       ORDER BY d.name`,
      [userId]
    );

    return res.json(rows);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement de vos départements.'
    });
  }
}

async function assignDirector(req, res) {
  try {
    const { userId, departmentId } = req.body;
    ensureUuid(userId);
    ensureUuid(departmentId);

    let director;

    await withTransaction(async (connection) => {
      const [user] = await connection.execute('SELECT id FROM users WHERE id = ?', [userId]);
      if (!user.length) {
        throw createHttpError(404, 'Utilisateur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [dept] = await connection.execute('SELECT id FROM departments WHERE id = ?', [departmentId]);
      if (!dept.length) {
        throw createHttpError(404, 'Département introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [existing] = await connection.execute(
        'SELECT id FROM department_directors WHERE user_id = ? AND department_id = ? LIMIT 1',
        [userId, departmentId]
      );
      if (existing.length) {
        throw createHttpError(409, 'Cet utilisateur est déjà directeur de ce département.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      const directorId = crypto.randomUUID();
      await connection.execute(
        'INSERT INTO department_directors (id, user_id, department_id, created_at) VALUES (?, ?, ?, NOW())',
        [directorId, userId, departmentId]
      );

      const [rows] = await connection.execute(
        `SELECT
           dd.id,
           dd.user_id,
           dd.department_id,
           u.email,
           u.first_name,
           u.last_name,
           d.name AS department_name,
           d.code AS department_code,
           dd.created_at
         FROM department_directors dd
         INNER JOIN users u ON u.id = dd.user_id
         INNER JOIN departments d ON d.id = dd.department_id
         WHERE dd.id = ?`,
        [directorId]
      );

      director = rows[0];
    });

    return res.status(201).json({
      id: director.id,
      user_id: director.user_id,
      department_id: director.department_id,
      email: director.email,
      first_name: director.first_name,
      last_name: director.last_name,
      department_name: director.department_name,
      department_code: director.department_code,
      created_at: director.created_at
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de l\'attribution du directeur.'
    });
  }
}

async function removeDirector(req, res) {
  try {
    const { directorId } = req.params;
    ensureUuid(directorId);

    await withTransaction(async (connection) => {
      const [existing] = await connection.execute(
        'SELECT id FROM department_directors WHERE id = ?',
        [directorId]
      );
      if (!existing.length) {
        throw createHttpError(404, 'Attribution de directeur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      await connection.execute('DELETE FROM department_directors WHERE id = ?', [directorId]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression de l\'attribution du directeur.'
    });
  }
}

// ============================================
// STAFF TASK MANAGEMENT
// ============================================

/**
 * Create a new staff task
 * POST /api/tasks
 */
async function createTask(req, res) {
  try {
    console.log('[Roles] createTask called with body:', JSON.stringify(req.body));
    console.log('[Roles] createTask headers - x-user-id:', req.headers['x-user-id']);
    
    const { 
      title, 
      description, 
      assignedTo, 
      priority = 'medium', 
      category = 'administrative',
      dueDate,
      adminNotes
    } = req.body;
    const assignedBy = req.headers['x-user-id'];

    // Validation
    if (!title || !assignedTo) {
      console.log('[Roles] Validation failed - title:', !!title, 'assignedTo:', !!assignedTo);
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'title and assignedTo are required' 
      });
    }

    if (!assignedBy) {
      console.log('[Roles] No assignedBy (x-user-id header missing)');
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'User ID not found in request' 
      });
    }

    // Validate priority
    const validPriorities = ['low', 'medium', 'high', 'urgent'];
    if (!validPriorities.includes(priority)) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: `Invalid priority. Valid values: ${validPriorities.join(', ')}` 
      });
    }

    // Validate category
    const validCategories = ['administrative', 'technical', 'maintenance', 'event', 'other'];
    if (!validCategories.includes(category)) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: `Invalid category. Valid values: ${validCategories.join(', ')}` 
      });
    }

    console.log('[Roles] Checking if user', assignedTo, 'is staff...');
    
    // Check if assigned user exists and is active staff
    const staffUserResult = await query(
      `SELECT u.id, u.first_name, u.last_name, GROUP_CONCAT(r.code) as role_codes
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE u.id = ? AND u.is_active = 1
       AND r.code = 'staff'
       GROUP BY u.id`,
      [assignedTo]
    );

    console.log('[Roles] Staff user query result:', staffUserResult);

    // Handle both array and object results
    const staffUser = Array.isArray(staffUserResult) ? staffUserResult[0] : staffUserResult;

    if (!staffUser || !staffUser.id) {
      console.log('[Roles] Staff member not found for ID:', assignedTo);
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Staff member not found or not active' 
      });
    }
    
    console.log(`[Roles] Creating task for staff user ${assignedTo} (${staffUser.first_name} ${staffUser.last_name})`);

    const taskId = crypto.randomUUID();

    await query(`
      INSERT INTO staff_tasks (
        id,
        title,
        description,
        assigned_to,
        assigned_by,
        priority,
        status,
        category,
        due_date,
        created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, ?, NOW())
    `, [
      taskId,
      title,
      description || null,
      assignedTo,
      assignedBy,
      priority,
      category,
      dueDate || null
    ]);

    console.log(`[Roles] Task ${taskId} created successfully`);

    const createdResult = await query(`
      SELECT 
        t.*,
        CONCAT(u_assigned.first_name, ' ', u_assigned.last_name) as assigned_to_name,
        u_assigned.email as assigned_to_email,
        CONCAT(u_creator.first_name, ' ', u_creator.last_name) as assigned_by_name,
        u_creator.email as assigned_by_email
      FROM staff_tasks t
      INNER JOIN users u_assigned ON t.assigned_to = u_assigned.id
      INNER JOIN users u_creator ON t.assigned_by = u_creator.id
      WHERE t.id = ?
    `, [taskId]);

    const created = Array.isArray(createdResult) ? createdResult[0] : createdResult;
    console.log('[Roles] Retrieved created task:', created);

    // Send notification to assigned staff member
    try {
      const priorityEmoji = {
        'low': '📋',
        'medium': '📌',
        'high': '⚠️',
        'urgent': '🚨'
      };
      const dueDateText = dueDate ? ` - Échéance: ${new Date(dueDate).toLocaleDateString('fr-FR')}` : '';
      
      await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
        userId: assignedTo,
        type: 'task_assigned',
        title: 'Nouvelle tâche assignée',
        body: `${priorityEmoji[priority]} ${title}${dueDateText}`,
        meta: JSON.stringify({
          task_id: taskId,
          title,
          priority,
          category,
          due_date: dueDate,
          assigned_by: assignedBy,
          assigned_by_name: created.assigned_by_name
        })
      }, { timeout: 3000 });
      console.log(`[Roles] Notified staff member ${assignedTo} about new task`);
    } catch (notifError) {
      console.warn('[Roles] Failed to send task notification:', notifError.message);
    }

    res.status(201).json({
      success: true,
      message: 'Task created and assigned successfully',
      task: created
    });

  } catch (error) {
    console.error('[Roles] Create task error:', error);
    console.error('[Roles] Error stack:', error.stack);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to create task: ' + error.message 
    });
  }
}

/**
 * Get staff tasks (filtered by user role)
 * GET /api/tasks?userId=...&status=...&priority=...&limit=50&offset=0
 */
async function getStaffTasks(req, res) {
  try {
    const { 
      userId, 
      status, 
      priority, 
      category,
      limit = 50, 
      offset = 0 
    } = req.query;

    let sqlQuery = `
      SELECT 
        t.*,
        CONCAT(u_assigned.first_name, ' ', u_assigned.last_name) as assigned_to_name,
        u_assigned.email as assigned_to_email,
        CONCAT(u_creator.first_name, ' ', u_creator.last_name) as assigned_by_name,
        u_creator.email as assigned_by_email,
        DATEDIFF(t.due_date, NOW()) as days_until_due
      FROM staff_tasks t
      INNER JOIN users u_assigned ON t.assigned_to = u_assigned.id
      INNER JOIN users u_creator ON t.assigned_by = u_creator.id
      WHERE 1=1
    `;

    const params = [];

    // Filter by assigned user (for staff viewing their own tasks)
    if (userId) {
      sqlQuery += ` AND t.assigned_to = ?`;
      params.push(userId);
    }

    // Filter by status
    if (status) {
      sqlQuery += ` AND t.status = ?`;
      params.push(status);
    }

    // Filter by priority
    if (priority) {
      sqlQuery += ` AND t.priority = ?`;
      params.push(priority);
    }

    // Filter by category
    if (category) {
      sqlQuery += ` AND t.category = ?`;
      params.push(category);
    }

    sqlQuery += ` ORDER BY 
      CASE t.priority 
        WHEN 'urgent' THEN 1 
        WHEN 'high' THEN 2 
        WHEN 'medium' THEN 3 
        WHEN 'low' THEN 4 
      END,
      t.due_date ASC,
      t.created_at DESC
      LIMIT ? OFFSET ?
    `;

    params.push(parseInt(limit), parseInt(offset));

    const tasks = await query(sqlQuery, params);

    // Get total count
    let countQuery = `SELECT COUNT(*) as total FROM staff_tasks t WHERE 1=1`;
    const countParams = [];

    if (userId) {
      countQuery += ` AND t.assigned_to = ?`;
      countParams.push(userId);
    }
    if (status) {
      countQuery += ` AND t.status = ?`;
      countParams.push(status);
    }
    if (priority) {
      countQuery += ` AND t.priority = ?`;
      countParams.push(priority);
    }
    if (category) {
      countQuery += ` AND t.category = ?`;
      countParams.push(category);
    }

    const countResult = await query(countQuery, countParams);
    console.log('[Roles] Count query result:', countResult);

    // Get summary statistics
    const statsResult = await query(`
      SELECT 
        COUNT(*) as total,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'in_progress' THEN 1 ELSE 0 END) as in_progress,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed,
        SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END) as cancelled,
        SUM(CASE WHEN priority = 'urgent' THEN 1 ELSE 0 END) as urgent,
        SUM(CASE WHEN due_date < NOW() AND status NOT IN ('completed', 'cancelled') THEN 1 ELSE 0 END) as overdue
      FROM staff_tasks t
      WHERE 1=1 ${userId ? 'AND t.assigned_to = ?' : ''}
    `, userId ? [userId] : []);
    console.log('[Roles] Statistics query result:', statsResult);

    const stats = Array.isArray(statsResult) && statsResult.length > 0 ? statsResult[0] : {
      total: 0,
      pending: 0,
      in_progress: 0,
      completed: 0,
      cancelled: 0,
      urgent: 0,
      overdue: 0
    };

    res.json({
      tasks: tasks.map(t => ({
        ...t,
        is_overdue: t.days_until_due !== null && t.days_until_due < 0 && !['completed', 'cancelled'].includes(t.status)
      })),
      statistics: stats,
      pagination: {
        total: Array.isArray(countResult) && countResult.length > 0 ? countResult[0].total : 0,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });

  } catch (error) {
    console.error('Get staff tasks error:', error);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to fetch tasks' 
    });
  }
}

/**
 * Update task status (staff can update their tasks)
 * PATCH /api/tasks/:taskId/status
 */
async function updateTaskStatus(req, res) {
  try {
    const { taskId } = req.params;
    const { status, staffNotes, completedAt } = req.body;
    const userId = req.headers['x-user-id'];

    // Validation
    if (!status) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: 'status is required' 
      });
    }

    const validStatuses = ['pending', 'in_progress', 'completed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ 
        error: 'ValidationError', 
        message: `Invalid status. Valid values: ${validStatuses.join(', ')}` 
      });
    }

    // Get task and verify user has permission
    const tasksResult = await query(
      'SELECT * FROM staff_tasks WHERE id = ?',
      [taskId]
    );

    const tasks = Array.isArray(tasksResult) ? tasksResult : [tasksResult];

    if (!tasks || tasks.length === 0 || !tasks[0].id) {
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Task not found' 
      });
    }

    const task = tasks[0];

    // Staff can only update their own tasks
    // Admin (assigned_by) can update any task
    if (task.assigned_to !== userId && task.assigned_by !== userId) {
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: 'You do not have permission to update this task' 
      });
    }

    // Build update query
    let updateQuery = 'UPDATE staff_tasks SET status = ?, updated_at = NOW()';
    const updateParams = [status];

    // Note: staff_notes and started_at columns don't exist in staff_tasks table

    if (status === 'completed') {
      updateQuery += ', completed_at = ?';
      updateParams.push(completedAt || new Date().toISOString());
    }

    updateQuery += ' WHERE id = ?';
    updateParams.push(taskId);

    await query(updateQuery, updateParams);

    // Get updated task
    const updatedResult = await query(`
      SELECT 
        t.*,
        CONCAT(u_assigned.first_name, ' ', u_assigned.last_name) as assigned_to_name,
        u_assigned.email as assigned_to_email,
        CONCAT(u_creator.first_name, ' ', u_creator.last_name) as assigned_by_name,
        u_creator.email as assigned_by_email
      FROM staff_tasks t
      INNER JOIN users u_assigned ON t.assigned_to = u_assigned.id
      INNER JOIN users u_creator ON t.assigned_by = u_creator.id
      WHERE t.id = ?
    `, [taskId]);

    const updated = Array.isArray(updatedResult) ? updatedResult[0] : updatedResult;

    res.json({
      success: true,
      message: 'Task status updated successfully',
      task: updated
    });

  } catch (error) {
    console.error('Update task status error:', error);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to update task status' 
    });
  }
}

/**
 * Get task by ID
 * GET /api/tasks/:taskId
 */
async function getTaskById(req, res) {
  try {
    const { taskId } = req.params;
    const userId = req.headers['x-user-id'];

    const tasks = await query(`
      SELECT 
        t.*,
        CONCAT(u_assigned.first_name, ' ', u_assigned.last_name) as assigned_to_name,
        u_assigned.email as assigned_to_email,
        u_assigned.phone as assigned_to_phone,
        CONCAT(u_creator.first_name, ' ', u_creator.last_name) as assigned_by_name,
        u_creator.email as assigned_by_email,
        DATEDIFF(t.due_date, NOW()) as days_until_due
      FROM staff_tasks t
      INNER JOIN users u_assigned ON t.assigned_to = u_assigned.id
      INNER JOIN users u_creator ON t.assigned_by = u_creator.id
      WHERE t.id = ?
    `, [taskId]);

    if (tasks.length === 0) {
      return res.status(404).json({ 
        error: 'NotFound', 
        message: 'Task not found' 
      });
    }

    const task = tasks[0];

    // Check permission: staff can only view their own tasks, admins can view all
    if (task.assigned_to !== userId && task.assigned_by !== userId) {
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: 'You do not have permission to view this task' 
      });
    }

    res.json({
      ...task,
      is_overdue: task.days_until_due !== null && task.days_until_due < 0 && !['completed', 'cancelled'].includes(task.status)
    });

  } catch (error) {
    console.error('Get task by ID error:', error);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to fetch task' 
    });
  }
}

/**
 * Get list of staff users for task assignment
 */
async function getStaffList(req, res) {
  try {
    const rows = await query(
      `SELECT
         u.id,
         u.email,
         u.first_name,
         u.last_name,
         GROUP_CONCAT(DISTINCT r.name) AS role_names
       FROM users u
       INNER JOIN user_roles ur ON ur.user_id = u.id
       INNER JOIN roles r ON r.id = ur.role_id
       WHERE u.is_active = 1
       AND r.code = 'staff'
       GROUP BY u.id
       ORDER BY u.last_name ASC, u.first_name ASC`
    );

    console.log('[Roles] getStaffList found', rows.length, 'staff members (staff role only)');

    const staff = rows.map(row => ({
      user_id: row.id,
      email: row.email,
      first_name: row.first_name,
      last_name: row.last_name,
      full_name: `${row.first_name} ${row.last_name}`,
      role_names: row.role_names ? row.role_names.split(',').filter(Boolean) : []
    }));

    res.json({ staff });
  } catch (error) {
    console.error('Get staff list error:', error);
    res.status(500).json({ 
      error: 'InternalError', 
      message: 'Failed to fetch staff list' 
    });
  }
}

/**
 * Create a new user with full details
 * POST /api/users
 */
async function createUser(req, res) {
  try {
    const {
      email,
      password,
      first_name,
      last_name,
      phone,
      role_code,
      // Teacher-specific fields
      teacher_number,
      department_id,
      specialization,
      hire_date,
      office_location,
      office_hours,
      // Student-specific fields
      student_number,
      program_id,
      level_id,
      group_id,
      enrollment_date,
      date_of_birth,
      place_of_birth,
      nationality,
      address,
      emergency_contact,
      emergency_phone
    } = req.body;

    // Validation
    if (!email || !password || !first_name || !last_name || !role_code) {
      throw createHttpError(400, 'Les champs email, password, first_name, last_name et role_code sont obligatoires.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw createHttpError(400, 'Format d\'email invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Validate password strength
    if (password.length < 6) {
      throw createHttpError(400, 'Le mot de passe doit contenir au moins 6 caractères.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    let createdUser;

    await withTransaction(async (connection) => {
      // Check if email already exists
      const [existingEmail] = await connection.execute(
        'SELECT id FROM users WHERE email = ? LIMIT 1',
        [email]
      );
      if (existingEmail.length) {
        throw createHttpError(409, 'Cet email existe déjà.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Check if role exists
      const [roleRows] = await connection.execute(
        'SELECT id FROM roles WHERE code = ? LIMIT 1',
        [role_code]
      );
      if (!roleRows.length) {
        throw createHttpError(404, 'Rôle introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }
      const roleId = roleRows[0].id;

      // Hash password
      const bcrypt = require('bcrypt');
      const password_hash = await bcrypt.hash(password, 10);

      // Generate username from email
      const username = email.split('@')[0];

      // Create user
      const userId = crypto.randomUUID();
      await connection.execute(
        `INSERT INTO users (id, username, email, password_hash, first_name, last_name, phone, is_active, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 1, NOW(), NOW())`,
        [userId, username, email, password_hash, first_name, last_name, phone || null]
      );

      // Assign role
      const userRoleId = crypto.randomUUID();
      await connection.execute(
        'INSERT INTO user_roles (id, user_id, role_id) VALUES (?, ?, ?)',
        [userRoleId, userId, roleId]
      );

      // Create role-specific profile
      if (role_code === 'teacher') {
        // Check if teacher_number already exists
        if (teacher_number) {
          const [existingTeacher] = await connection.execute(
            'SELECT id FROM teachers WHERE teacher_number = ? LIMIT 1',
            [teacher_number]
          );
          if (existingTeacher.length) {
            throw createHttpError(409, 'Ce numéro d\'enseignant existe déjà.', {
              codeName: 'ConflictError',
              errorType: 'conflict'
            });
          }
        }

        const teacherId = crypto.randomUUID();
        await connection.execute(
          `INSERT INTO teachers (id, user_id, teacher_number, department_id, specialization, hire_date, office_location, office_hours, is_active, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, NOW(), NOW())`,
          [
            teacherId,
            userId,
            teacher_number || `T-${Date.now().toString().slice(-6)}`,
            department_id || null,
            specialization || null,
            hire_date || null,
            office_location || null,
            office_hours || null
          ]
        );
      } else if (role_code === 'student') {
        // Check if student_number already exists
        if (student_number) {
          const [existingStudent] = await connection.execute(
            'SELECT id FROM students WHERE student_number = ? LIMIT 1',
            [student_number]
          );
          if (existingStudent.length) {
            throw createHttpError(409, 'Ce numéro d\'étudiant existe déjà.', {
              codeName: 'ConflictError',
              errorType: 'conflict'
            });
          }
        }

        // Validate required fields for student
        if (!program_id || !level_id || !enrollment_date) {
          throw createHttpError(400, 'Les champs program_id, level_id et enrollment_date sont obligatoires pour les étudiants.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }

        const studentId = crypto.randomUUID();
        await connection.execute(
          `INSERT INTO students (id, user_id, student_number, program_id, level_id, group_id, enrollment_date, date_of_birth, place_of_birth, nationality, address, emergency_contact, emergency_phone, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW(), NOW())`,
          [
            studentId,
            userId,
            student_number || `S-${Date.now().toString().slice(-6)}`,
            program_id,
            level_id,
            group_id || null,
            enrollment_date,
            date_of_birth || null,
            place_of_birth || null,
            nationality || null,
            address || null,
            emergency_contact || null,
            emergency_phone || null
          ]
        );
      }

      // Fetch created user with roles
      const [userRows] = await connection.execute(
        `SELECT
           u.id,
           u.email,
           u.first_name,
           u.last_name,
           u.phone,
           u.is_active,
           u.created_at,
           GROUP_CONCAT(DISTINCT r.code) AS role_codes,
           GROUP_CONCAT(DISTINCT r.name) AS role_names
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = ?
         GROUP BY u.id`,
        [userId]
      );

      createdUser = userRows[0];
    });

    return res.status(201).json({
      id: createdUser.id,
      email: createdUser.email,
      first_name: createdUser.first_name,
      last_name: createdUser.last_name,
      phone: createdUser.phone,
      is_active: !!createdUser.is_active,
      role_codes: createdUser.role_codes ? createdUser.role_codes.split(',') : [],
      role_names: createdUser.role_names ? createdUser.role_names.split(',') : [],
      created_at: createdUser.created_at
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création de l\'utilisateur.'
    });
  }
}

/**
 * Update an existing user
 * PUT /api/users/:userId
 */
async function updateUser(req, res) {
  try {
    const { userId } = req.params;
    ensureUuid(userId);

    const {
      email,
      first_name,
      last_name,
      phone,
      is_active,
      password // Optional - only update if provided
    } = req.body;

    // Validation
    if (!email || !first_name || !last_name) {
      throw createHttpError(400, 'Les champs email, first_name et last_name sont obligatoires.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      throw createHttpError(400, 'Format d\'email invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    let updatedUser;

    await withTransaction(async (connection) => {
      // Check if user exists
      const [userCheck] = await connection.execute(
        'SELECT id FROM users WHERE id = ? FOR UPDATE',
        [userId]
      );
      if (!userCheck.length) {
        throw createHttpError(404, 'Utilisateur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Check if email is taken by another user
      const [emailCheck] = await connection.execute(
        'SELECT id FROM users WHERE email = ? AND id != ? LIMIT 1',
        [email, userId]
      );
      if (emailCheck.length) {
        throw createHttpError(409, 'Cet email est déjà utilisé par un autre utilisateur.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Build update query
      let updateQuery = 'UPDATE users SET email = ?, first_name = ?, last_name = ?, phone = ?, is_active = ?, updated_at = NOW()';
      let updateParams = [email, first_name, last_name, phone || null, is_active !== undefined ? is_active : 1];

      // Update password if provided
      if (password) {
        if (password.length < 6) {
          throw createHttpError(400, 'Le mot de passe doit contenir au moins 6 caractères.', {
            codeName: 'ValidationError',
            errorType: 'validation'
          });
        }
        const bcrypt = require('bcrypt');
        const password_hash = await bcrypt.hash(password, 10);
        updateQuery += ', password_hash = ?';
        updateParams.push(password_hash);
      }

      updateQuery += ' WHERE id = ?';
      updateParams.push(userId);

      await connection.execute(updateQuery, updateParams);

      // Fetch updated user with roles
      const [userRows] = await connection.execute(
        `SELECT
           u.id,
           u.email,
           u.first_name,
           u.last_name,
           u.phone,
           u.is_active,
           u.updated_at,
           GROUP_CONCAT(DISTINCT r.code) AS role_codes,
           GROUP_CONCAT(DISTINCT r.name) AS role_names
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         LEFT JOIN roles r ON r.id = ur.role_id
         WHERE u.id = ?
         GROUP BY u.id`,
        [userId]
      );

      updatedUser = userRows[0];
    });

    return res.json({
      id: updatedUser.id,
      email: updatedUser.email,
      first_name: updatedUser.first_name,
      last_name: updatedUser.last_name,
      phone: updatedUser.phone,
      is_active: !!updatedUser.is_active,
      role_codes: updatedUser.role_codes ? updatedUser.role_codes.split(',') : [],
      role_names: updatedUser.role_names ? updatedUser.role_names.split(',') : [],
      updated_at: updatedUser.updated_at
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour de l\'utilisateur.'
    });
  }
}

/**
 * Delete a user
 * DELETE /api/users/:userId
 */
async function deleteUser(req, res) {
  try {
    const { userId } = req.params;
    ensureUuid(userId);

    await withTransaction(async (connection) => {
      // Check if user exists
      const [userCheck] = await connection.execute(
        'SELECT id FROM users WHERE id = ? FOR UPDATE',
        [userId]
      );
      if (!userCheck.length) {
        throw createHttpError(404, 'Utilisateur introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      // Delete related records first (teacher/student profiles will be handled by CASCADE)
      await connection.execute('DELETE FROM user_roles WHERE user_id = ?', [userId]);

      // Delete user
      await connection.execute('DELETE FROM users WHERE id = ?', [userId]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression de l\'utilisateur.'
    });
  }
}

/**
 * Get a single user by ID with full details
 * GET /api/users/:userId
 */
async function getUserById(req, res) {
  try {
    const { userId } = req.params;
    ensureUuid(userId);

    const userRows = await query(
      `SELECT
         u.id,
         u.username,
         u.email,
         u.first_name,
         u.last_name,
         u.phone,
         u.is_active,
         u.created_at,
         u.updated_at,
         GROUP_CONCAT(DISTINCT r.id) AS role_ids,
         GROUP_CONCAT(DISTINCT r.code) AS role_codes,
         GROUP_CONCAT(DISTINCT r.name) AS role_names
       FROM users u
       LEFT JOIN user_roles ur ON ur.user_id = u.id
       LEFT JOIN roles r ON r.id = ur.role_id
       WHERE u.id = ?
       GROUP BY u.id`,
      [userId]
    );

    if (!userRows || userRows.length === 0) {
      throw createHttpError(404, 'Utilisateur introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    const user = userRows[0];
    const roleCodes = user.role_codes ? user.role_codes.split(',') : [];

    // Get role-specific profile data
    let profileData = {};

    if (roleCodes.includes('teacher')) {
      const teacherRows = await query(
        `SELECT t.*, d.name as department_name, d.code as department_code
         FROM teachers t
         LEFT JOIN departments d ON d.id = t.department_id
         WHERE t.user_id = ?`,
        [userId]
      );
      if (teacherRows.length > 0) {
        profileData.teacher = teacherRows[0];
      }
    }

    if (roleCodes.includes('student')) {
      const studentRows = await query(
        `SELECT s.*, 
                p.name as program_name, p.code as program_code,
                l.name as level_name, l.ordinal as level_ordinal,
                g.name as group_name, g.code as group_code
         FROM students s
         LEFT JOIN programs p ON p.id = s.program_id
         LEFT JOIN levels l ON l.id = s.level_id
         LEFT JOIN groups_tbl g ON g.id = s.group_id
         WHERE s.user_id = ?`,
        [userId]
      );
      if (studentRows.length > 0) {
        profileData.student = studentRows[0];
      }
    }

    return res.json({
      id: user.id,
      username: user.username,
      email: user.email,
      first_name: user.first_name,
      last_name: user.last_name,
      phone: user.phone,
      is_active: !!user.is_active,
      created_at: user.created_at,
      updated_at: user.updated_at,
      role_ids: user.role_ids ? user.role_ids.split(',') : [],
      role_codes: roleCodes,
      role_names: user.role_names ? user.role_names.split(',') : [],
      profile: profileData
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement de l\'utilisateur.'
    });
  }
}

/**
 * Validate email uniqueness
 * POST /api/users/validate-email
 */
async function validateEmail(req, res) {
  try {
    const { email, userId } = req.body;

    if (!email) {
      throw createHttpError(400, 'Email requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const params = [email];
    let query_str = 'SELECT id FROM users WHERE email = ?';
    
    if (userId) {
      query_str += ' AND id != ?';
      params.push(userId);
    }
    
    query_str += ' LIMIT 1';

    const rows = await query(query_str, params);

    return res.json({
      available: rows.length === 0,
      exists: rows.length > 0
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la validation de l\'email.'
    });
  }
}

/**
 * Generate unique code for user by role
 * POST /api/users/generate-code
 */
async function generateUserCode(req, res) {
  try {
    const { role_code } = req.body;

    if (!role_code) {
      throw createHttpError(400, 'Le code de rôle est requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    let prefix = '';
    let tableName = '';
    let columnName = '';

    switch (role_code) {
      case 'teacher':
        prefix = 'T';
        tableName = 'teachers';
        columnName = 'teacher_number';
        break;
      case 'student':
        prefix = 'S';
        tableName = 'students';
        columnName = 'student_number';
        break;
      case 'staff':
        prefix = 'STAFF';
        tableName = null; // Staff doesn't have a separate table
        break;
      case 'admin':
        prefix = 'ADM';
        tableName = null;
        break;
      default:
        prefix = 'USR';
        tableName = null;
    }

    let code;
    let isUnique = false;
    let attempts = 0;
    const maxAttempts = 10;

    while (!isUnique && attempts < maxAttempts) {
      // Generate random number
      const randomNum = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
      code = `${prefix}-${randomNum}`;

      // Check uniqueness
      if (tableName && columnName) {
        const rows = await query(
          `SELECT id FROM ${tableName} WHERE ${columnName} = ? LIMIT 1`,
          [code]
        );
        isUnique = rows.length === 0;
      } else {
        // For roles without specific tables, just generate code
        isUnique = true;
      }

      attempts++;
    }

    if (!isUnique) {
      throw createHttpError(500, 'Impossible de générer un code unique après plusieurs tentatives.', {
        codeName: 'GenerationError',
        errorType: 'server_error'
      });
    }

    return res.json({
      code,
      prefix,
      role_code
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la génération du code utilisateur.'
    });
  }
}

// ==================== Dropdown Data Endpoints ====================

/**
 * Get all departments for dropdown
 */
async function getDepartments(req, res) {
  try {
    const rows = await query(
      `SELECT id, code, name FROM departments ORDER BY name`,
      []
    );

    return res.json(rows);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de récupération des départements.'
    });
  }
}

/**
 * Get all programs for dropdown
 */
async function getPrograms(req, res) {
  try {
    const { department_id } = req.query;
    
    let sql = `SELECT p.id, p.code, p.name, p.department_id, d.name as department_name
       FROM programs p
       LEFT JOIN departments d ON d.id = p.department_id
       WHERE 1=1`;
    
    const params = [];
    
    if (department_id) {
      sql += ` AND p.department_id = ?`;
      params.push(department_id);
    }
    
    sql += ` ORDER BY p.name`;
    
    const rows = await query(sql, params);

    return res.json(rows);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de récupération des programmes.'
    });
  }
}

/**
 * Get all levels for dropdown
 */
async function getLevels(req, res) {
  try {
    const rows = await query(
      `SELECT l.id, l.code, l.name, l.program_id, p.name as program_name
       FROM levels l
       LEFT JOIN programs p ON p.id = l.program_id
       ORDER BY l.ordinal, l.name`,
      []
    );

    return res.json(rows);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de récupération des niveaux.'
    });
  }
}

/**
 * Get all groups for dropdown
 */
async function getGroups(req, res) {
  try {
    const { specialty_id, program_id, level_id } = req.query;
    
    let sql = `SELECT g.id, g.code, g.name, g.level_id, l.name as level_name, l.program_id
       FROM groups_tbl g
       LEFT JOIN levels l ON l.id = g.level_id
       WHERE 1=1`;
    
    const params = [];
    
    // Support both specialty_id and program_id (they're the same)
    const programFilter = specialty_id || program_id;
    if (programFilter) {
      sql += ` AND l.program_id = ?`;
      params.push(programFilter);
    }
    
    if (level_id) {
      sql += ` AND g.level_id = ?`;
      params.push(level_id);
    }
    
    sql += ` ORDER BY g.name`;
    
    const rows = await query(sql, params);

    return res.json(rows);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de récupération des groupes.'
    });
  }
}

// ==================== Email & Password Generators ====================

/**
 * Generate unique email based on role
 */
async function generateEmail(req, res) {
  try {
    const { role_code } = req.body;
    
    if (!role_code) {
      throw createHttpError(400, 'Le code du rôle est requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Map role codes to email prefixes
    const prefixMap = {
      'teacher': 'teacher',
      'student': 'student',
      'staff': 'staff',
      'admin': 'admin'
    };
    
    const prefix = prefixMap[role_code] || 'user';
    
    // Find highest existing number for this role
    const rows = await query(
      `SELECT email FROM users 
       WHERE email LIKE ? 
       ORDER BY email DESC LIMIT 1`,
      [`${prefix}.%@iset.tn`]
    );
    
    let nextNumber = 1;
    if (rows.length > 0) {
      // Extract number from email like "student.00123@iset.tn"
      const match = rows[0].email.match(/\.(\d+)@/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      }
    }
    
    // Format with leading zeros (5 digits)
    const formattedNumber = String(nextNumber).padStart(5, '0');
    const email = `${prefix}.${formattedNumber}@iset.tn`;
    
    // Double-check uniqueness
    const existing = await query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      // If collision (rare), try next number
      const retryNumber = String(nextNumber + 1).padStart(5, '0');
      const retryEmail = `${prefix}.${retryNumber}@iset.tn`;
      return res.json({ email: retryEmail, role_code, prefix });
    }
    
    return res.json({ email, role_code, prefix });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de génération de l\'email.'
    });
  }
}

/**
 * Generate secure random password (12 characters)
 */
async function generatePassword(req, res) {
  try {
    const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Exclude I, O (look like 1, 0)
    const lowercase = 'abcdefghijkmnopqrstuvwxyz'; // Exclude l (looks like 1)
    const numbers = '23456789'; // Exclude 0, 1 (confusing)
    const symbols = '@#$%&*!';
    const allChars = uppercase + lowercase + numbers + symbols;
    
    // Ensure at least one of each character type
    let password = '';
    password += uppercase[crypto.randomInt(0, uppercase.length)];
    password += lowercase[crypto.randomInt(0, lowercase.length)];
    password += numbers[crypto.randomInt(0, numbers.length)];
    password += symbols[crypto.randomInt(0, symbols.length)];
    
    // Fill remaining 8 characters randomly
    for (let i = 0; i < 8; i++) {
      password += allChars[crypto.randomInt(0, allChars.length)];
    }
    
    // Shuffle the password to randomize positions
    password = password.split('').sort(() => crypto.randomInt(0, 3) - 1).join('');
    
    return res.json({ password });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de génération du mot de passe.'
    });
  }
}

// ==================== Email & Password Generators ====================

/**
 * Generate unique email based on role
 */
async function generateEmail(req, res) {
  try {
    const { role_code } = req.body;
    
    if (!role_code) {
      throw createHttpError(400, 'Le code du rôle est requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Map role codes to email prefixes
    const prefixMap = {
      'teacher': 'teacher',
      'student': 'student',
      'staff': 'staff',
      'admin': 'admin'
    };
    
    const prefix = prefixMap[role_code] || 'user';
    
    // Find highest existing number for this role
    const rows = await query(
      `SELECT email FROM users 
       WHERE email LIKE ? 
       ORDER BY email DESC LIMIT 1`,
      [`${prefix}.%@iset.tn`]
    );
    
    let nextNumber = 1;
    if (rows.length > 0) {
      // Extract number from email like "student.00123@iset.tn"
      const match = rows[0].email.match(/\.(\d+)@/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      }
    }
    
    // Format with leading zeros (5 digits)
    const formattedNumber = String(nextNumber).padStart(5, '0');
    const email = `${prefix}.${formattedNumber}@iset.tn`;
    
    // Double-check uniqueness
    const existing = await query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      // If collision (rare), try next number
      const retryNumber = String(nextNumber + 1).padStart(5, '0');
      const retryEmail = `${prefix}.${retryNumber}@iset.tn`;
      return res.json({ email: retryEmail, role_code, prefix });
    }
    
    return res.json({ email, role_code, prefix });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de génération de l\'email.'
    });
  }
}

/**
 * Generate secure random password (12 characters)
 */
async function generatePassword(req, res) {
  try {
    const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Exclude I, O (look like 1, 0)
    const lowercase = 'abcdefghijkmnopqrstuvwxyz'; // Exclude l (looks like 1)
    const numbers = '23456789'; // Exclude 0, 1 (confusing)
    const symbols = '@#$%&*!';
    const allChars = uppercase + lowercase + numbers + symbols;
    
    // Ensure at least one of each character type
    let password = '';
    password += uppercase[crypto.randomInt(0, uppercase.length)];
    password += lowercase[crypto.randomInt(0, lowercase.length)];
    password += numbers[crypto.randomInt(0, numbers.length)];
    password += symbols[crypto.randomInt(0, symbols.length)];
    
    // Fill remaining 8 characters randomly
    for (let i = 0; i < 8; i++) {
      password += allChars[crypto.randomInt(0, allChars.length)];
    }
    
    // Shuffle the password to randomize positions
    password = password.split('').sort(() => crypto.randomInt(0, 3) - 1).join('');
    
    return res.json({ password });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de génération du mot de passe.'
    });
  }
}

/**
 * Generate unique email in format: role.XXXX@iset.tn
 */
async function generateUniqueEmail(req, res) {
  try {
    const { role_code } = req.body;
    
    if (!role_code) {
      throw createHttpError(400, 'role_code is required');
    }

    // Map role codes to email prefixes
    const rolePrefixMap = {
      'teacher': 'teacher',
      'student': 'student',
      'staff': 'staff',
      'admin': 'admin'
    };

    const prefix = rolePrefixMap[role_code] || role_code;

    // Find the last email for this role
    const existingEmails = await query(
      `SELECT email FROM users 
       WHERE email LIKE ? 
       ORDER BY email DESC 
       LIMIT 1`,
      [`${prefix}.%@iset.tn`]
    );

    let nextNumber = 1;
    
    if (existingEmails.length > 0) {
      const lastEmail = existingEmails[0].email;
      // Extract number from format: "role.XXXX@iset.tn"
      const match = lastEmail.match(/\.(\d+)@/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      }
    }

    // Pad number to 4 digits
    const paddedNumber = nextNumber.toString().padStart(4, '0');
    const email = `${prefix}.${paddedNumber}@iset.tn`;

    // Verify uniqueness (in case of race condition)
    const existing = await query('SELECT id FROM users WHERE email = ?', [email]);
    if (existing.length > 0) {
      // Increment and retry once
      const retryEmail = `${prefix}.${(nextNumber + 1).toString().padStart(4, '0')}@iset.tn`;
      return res.json({ email: retryEmail, number: paddedNumber });
    }

    return res.json({ email, number: paddedNumber });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Failed to generate unique email.'
    });
  }
}

/**
 * Generate secure password (12 characters)
 */
async function generateSecurePassword(req, res) {
  try {
    const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // Exclude I, O (confusing)
    const lowercase = 'abcdefghjkmnpqrstuvwxyz'; // Exclude i, l, o (confusing)
    const numbers = '23456789';
    const symbols = '@#$%&*!';
    const allChars = uppercase + lowercase + numbers + symbols;
    
    let password = '';
    // Ensure at least one of each type
    password += uppercase[crypto.randomInt(0, uppercase.length)];
    password += lowercase[crypto.randomInt(0, lowercase.length)];
    password += numbers[crypto.randomInt(0, numbers.length)];
    password += symbols[crypto.randomInt(0, symbols.length)];
    
    // Fill remaining 8 characters
    for (let i = 0; i < 8; i++) {
      password += allChars[crypto.randomInt(0, allChars.length)];
    }
    
    // Shuffle
    password = password.split('').sort(() => crypto.randomInt(0, 3) - 1).join('');
    
    return res.json({ password });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Failed to generate password.'
    });
  }
}

/**
 * Generate both email and password
 */
async function generateCredentials(req, res) {
  try {
    const { role_code } = req.body;
    
    if (!role_code) {
      throw createHttpError(400, 'role_code is required');
    }

    // Generate email
    const rolePrefixMap = {
      'teacher': 'teacher',
      'student': 'student',
      'staff': 'staff',
      'admin': 'admin'
    };

    const prefix = rolePrefixMap[role_code] || role_code;

    const existingEmails = await query(
      `SELECT email FROM users 
       WHERE email LIKE ? 
       ORDER BY email DESC 
       LIMIT 1`,
      [`${prefix}.%@iset.tn`]
    );

    let nextNumber = 1;
    if (existingEmails.length > 0) {
      const lastEmail = existingEmails[0].email;
      const match = lastEmail.match(/\.(\d+)@/);
      if (match) {
        nextNumber = parseInt(match[1], 10) + 1;
      }
    }

    const paddedNumber = nextNumber.toString().padStart(4, '0');
    const email = `${prefix}.${paddedNumber}@iset.tn`;

    // Generate password
    const uppercase = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
    const lowercase = 'abcdefghjkmnpqrstuvwxyz';
    const numbers = '23456789';
    const symbols = '@#$%&*!';
    const allChars = uppercase + lowercase + numbers + symbols;
    
    let password = '';
    password += uppercase[crypto.randomInt(0, uppercase.length)];
    password += lowercase[crypto.randomInt(0, lowercase.length)];
    password += numbers[crypto.randomInt(0, numbers.length)];
    password += symbols[crypto.randomInt(0, symbols.length)];
    
    for (let i = 0; i < 8; i++) {
      password += allChars[crypto.randomInt(0, allChars.length)];
    }
    
    password = password.split('').sort(() => crypto.randomInt(0, 3) - 1).join('');

    return res.json({ 
      email, 
      password,
      role_code,
      number: paddedNumber 
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Failed to generate credentials.'
    });
  }
}

module.exports = {
  listRoles,
  getRoleById,
  createRole,
  updateRole,
  deleteRole,
  listUsers,
  getUserById,
  createUser,
  updateUser,
  deleteUser,
  validateEmail,
  generateUserCode,
  generateUniqueEmail,
  generateSecurePassword,
  generateCredentials,
  getDepartments,
  getPrograms,
  getLevels,
  getGroups,
  getUserRoles,
  assignRolesToUser,
  addRoleToUser,
  removeRoleFromUser,
  listDirectors,
  checkDirectorAccess,
  getMyDepartments,
  assignDirector,
  removeDirector,
  // Staff task management
  createTask,
  getStaffTasks,
  updateTaskStatus,
  getTaskById,
  getStaffList
};

