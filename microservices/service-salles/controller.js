// Service Salles - Controller (MySQL - rooms table)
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

const SERVICE_NAME = 'salles';
const CODE_REGEX = /^[A-Z0-9-]{2,12}$/;

const BASE_SELECT = `
  SELECT
    r.id,
    r.code,
    r.name,
    r.department_id,
    r.capacity,
    r.room_type_id,
    r.floor,
    r.building,
    r.equipment,
    r.is_available,
    r.attributes,
    r.created_at,
    r.updated_at,
    d.code AS department_code,
    d.name AS department_name,
    rt.code AS room_type_code,
    rt.name AS room_type_name,
    GROUP_CONCAT(
      CONCAT(et.icon, ' ', et.name, ' (', re.quantity, ')')
      ORDER BY et.name
      SEPARATOR ', '
    ) AS equipment_list
  FROM rooms r
  LEFT JOIN departments d ON d.id = r.department_id
  LEFT JOIN room_types rt ON rt.id = r.room_type_id
  LEFT JOIN room_equipment re ON re.room_id = r.id
  LEFT JOIN equipment_types et ON et.id = re.equipment_type_id
`;

function mapRoom(row) {
  // Parse attributes JSON if exists
  let parsedAttributes = null;
  if (row.attributes) {
    try {
      parsedAttributes = typeof row.attributes === 'string' 
        ? JSON.parse(row.attributes) 
        : row.attributes;
    } catch (e) {
      parsedAttributes = null;
    }
  }

  // Map room_type_code to seatingType for frontend compatibility
  let seatingType = 'standard';
  if (row.room_type_code === 'AMPHI') seatingType = 'amphi';
  else if (row.room_type_code === 'LAB') seatingType = 'laboratoire';
  else if (row.room_type_code === 'CLASSROOM') seatingType = 'standard';

  // Merge seatingType into attributes
  const attributes = parsedAttributes ? {
    hasProjector: !!parsedAttributes.hasProjector,
    hasAirConditioning: !!parsedAttributes.hasAirConditioning,
    seatingType: seatingType
  } : {
    hasProjector: false,
    hasAirConditioning: false,
    seatingType: seatingType
  };

  return {
    id: row.id,
    code: row.code,
    name: row.name,
    department_id: row.department_id,
    department_code: row.department_code,
    department_name: row.department_name,
    capacity: row.capacity,
    floor: row.floor || null,
    building: row.building || null,
    equipment: row.equipment || null,
    equipment_list: row.equipment_list || null,  // Add equipment list from JOIN
    is_available: row.is_available !== undefined ? !!row.is_available : true,
    room_type_id: row.room_type_id,
    room_type_code: row.room_type_code,
    room_type_name: row.room_type_name,
    attributes: attributes,
    created_at: row.created_at,
    updated_at: row.updated_at
  };
}

function validateRoomPayload(payload) {
  if (!payload || typeof payload !== 'object') {
    throw createHttpError(400, 'Le corps de la requête doit être un objet JSON.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const code = sanitizeString(payload.code).toUpperCase();
  const validation = validateCodeFormat(code, 'ROOM_CODE');
  if (!validation.valid) {
    throw createHttpError(400, validation.message + ' Format attendu: ' + FORMAT_DESCRIPTIONS.ROOM_CODE, {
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

  const capacity = Number(payload.capacity || 0);
  if (!Number.isFinite(capacity) || capacity < 0 || capacity > 400) {
    throw createHttpError(400, 'La capacité doit être un nombre entre 0 et 400.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  // New fields
  const floor = payload.floor ? sanitizeString(payload.floor) : null;
  if (floor && floor.length > 50) {
    throw createHttpError(400, 'L\'étage ne peut pas dépasser 50 caractères.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const building = payload.building ? sanitizeString(payload.building) : null;
  if (building && building.length > 100) {
    throw createHttpError(400, 'Le bâtiment ne peut pas dépasser 100 caractères.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const equipment = payload.equipment ? sanitizeString(payload.equipment) : null;
  if (equipment && equipment.length > 500) {
    throw createHttpError(400, 'L\'équipement ne peut pas dépasser 500 caractères.', {
      codeName: 'ValidationError',
      errorType: 'validation'
    });
  }

  const isAvailable = payload.is_available !== undefined ? !!payload.is_available : true;

  let attributes = null;
  if (payload.attributes && typeof payload.attributes === 'object') {
    const allowedKeys = new Set(['hasProjector', 'hasAirConditioning', 'seatingType']);
    const filtered = {};
    Object.entries(payload.attributes).forEach(([key, value]) => {
      if (allowedKeys.has(key)) {
        filtered[key] = value;
      }
    });
    attributes = filtered;
  }

  // Map seatingType to room_type_code for database lookup
  let roomTypeCode = 'CLASSROOM'; // Default
  if (attributes && attributes.seatingType) {
    const typeMap = {
      'standard': 'CLASSROOM',
      'amphi': 'AMPHI',
      'laboratoire': 'LAB'
    };
    roomTypeCode = typeMap[attributes.seatingType] || 'CLASSROOM';
  }

  // Remove seatingType from attributes JSON (will be stored via room_type_id FK)
  const storedAttributes = attributes ? {
    hasProjector: !!attributes.hasProjector,
    hasAirConditioning: !!attributes.hasAirConditioning
  } : null;

  return { 
    code, 
    name, 
    departmentId, 
    capacity, 
    floor, 
    building, 
    equipment, 
    isAvailable, 
    attributes: storedAttributes, 
    roomTypeCode 
  };
}

async function getAllRooms(req, res) {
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
      conditions.push('(UPPER(r.code) LIKE ? OR UPPER(r.name) LIKE ? OR UPPER(rt.name) LIKE ?)');
      filters.push(`%${searchTerm.toUpperCase()}%`, `%${searchTerm.toUpperCase()}%`, `%${searchTerm.toUpperCase()}%`);
    }

    if (departmentFilter) {
      if (!isUuid(departmentFilter)) {
        throw createHttpError(400, 'Filtre departmentId invalide.', {
          codeName: 'ValidationError',
          errorType: 'validation'
        });
      }
      conditions.push('r.department_id = ?');
      filters.push(departmentFilter);
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';

    const rows = await query(
      `${BASE_SELECT} ${whereClause} GROUP BY r.id ORDER BY r.code ASC LIMIT ? OFFSET ?`,
      [...filters, pageSize, offset]
    );

    const totals = await query(
      `SELECT COUNT(*) AS total FROM rooms r ${whereClause}`,
      filters
    );

    res.set('X-Total-Count', String(totals[0]?.total || 0));
    res.set('X-Page', String(page));
    res.set('X-Page-Size', String(pageSize));

    return res.json(rows.map(mapRoom));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des salles.'
    });
  }
}

async function getRoomById(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de salle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const rows = await query(`${BASE_SELECT} WHERE r.id = ? GROUP BY r.id`, [id]);
    if (!rows.length) {
      throw createHttpError(404, 'Salle introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    return res.json(mapRoom(rows[0]));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement de la salle.'
    });
  }
}

async function createRoom(req, res) {
  try {
    const payload = validateRoomPayload(req.body);
    let createdRoom;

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
        'SELECT id FROM rooms WHERE code = ? AND department_id = ? LIMIT 1 FOR UPDATE',
        [payload.code, payload.departmentId]
      );
      if (existing.length) {
        throw createHttpError(409, 'Ce code de salle existe déjà pour ce département.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Lookup room_type_id from code
      let roomTypeId = null;
      if (payload.roomTypeCode) {
        const [types] = await connection.execute(
          'SELECT id FROM room_types WHERE code = ? LIMIT 1',
          [payload.roomTypeCode]
        );
        roomTypeId = types.length ? types[0].id : null;
      }

      const id = crypto.randomUUID();
      await connection.execute(
        'INSERT INTO rooms (id, department_id, code, name, capacity, floor, building, equipment, is_available, room_type_id, attributes, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())',
        [id, payload.departmentId, payload.code, payload.name, payload.capacity, payload.floor, payload.building, payload.equipment, payload.isAvailable ? 1 : 0, roomTypeId, payload.attributes ? JSON.stringify(payload.attributes) : null]
      );

      // Handle equipment assignments from frontend
      if (req.body.selectedEquipmentIds && Array.isArray(req.body.selectedEquipmentIds)) {
        for (const equipment of req.body.selectedEquipmentIds) {
          if (equipment.equipment_type_id && equipment.quantity > 0) {
            // Check stock availability
            const [stockRows] = await connection.execute(
              'SELECT available_stock, name FROM equipment_types WHERE id = ?',
              [equipment.equipment_type_id]
            );
            
            if (!stockRows.length || stockRows[0].available_stock < equipment.quantity) {
              const equipName = stockRows.length > 0 ? stockRows[0].name : 'équipement';
              const available = stockRows.length > 0 ? stockRows[0].available_stock : 0;
              throw createHttpError(400, `Stock insuffisant pour ${equipName}. Disponible: ${available}, Demandé: ${equipment.quantity}`, {
                codeName: 'ValidationError',
                errorType: 'validation'
              });
            }

            // Insert room equipment
            const equipmentId = crypto.randomUUID();
            await connection.execute(
              'INSERT INTO room_equipment (id, room_id, equipment_type_id, quantity) VALUES (?, ?, ?, ?)',
              [equipmentId, id, equipment.equipment_type_id, equipment.quantity]
            );
          }
        }
      }

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE r.id = ? GROUP BY r.id`, [id]);
      createdRoom = rows[0];
    });

    return res.status(201).json(mapRoom(createdRoom));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la création de la salle.'
    });
  }
}

async function updateRoom(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de salle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    const payload = validateRoomPayload(req.body);
    let updatedRoom;

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id, department_id FROM rooms WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Salle introuvable.', {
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
        'SELECT id FROM rooms WHERE code = ? AND department_id = ? AND id <> ? LIMIT 1 FOR UPDATE',
        [payload.code, payload.departmentId, id]
      );
      if (conflict.length) {
        throw createHttpError(409, 'Ce code de salle existe déjà pour ce département.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      // Lookup room_type_id from code
      let roomTypeId = null;
      if (payload.roomTypeCode) {
        const [types] = await connection.execute(
          'SELECT id FROM room_types WHERE code = ? LIMIT 1',
          [payload.roomTypeCode]
        );
        roomTypeId = types.length ? types[0].id : null;
      }

      await connection.execute(
        'UPDATE rooms SET department_id = ?, code = ?, name = ?, capacity = ?, floor = ?, building = ?, equipment = ?, is_available = ?, room_type_id = ?, attributes = ?, updated_at = NOW() WHERE id = ?',
        [payload.departmentId, payload.code, payload.name, payload.capacity, payload.floor, payload.building, payload.equipment, payload.isAvailable ? 1 : 0, roomTypeId, payload.attributes ? JSON.stringify(payload.attributes) : null, id]
      );

      // Handle equipment updates from frontend
      if (req.body.selectedEquipmentIds && Array.isArray(req.body.selectedEquipmentIds)) {
        // Delete existing equipment for this room (triggers will return stock)
        await connection.execute('DELETE FROM room_equipment WHERE room_id = ?', [id]);

        // Add new equipment assignments
        for (const equipment of req.body.selectedEquipmentIds) {
          if (equipment.equipment_type_id && equipment.quantity > 0) {
            // Check stock availability
            const [stockRows] = await connection.execute(
              'SELECT available_stock, name FROM equipment_types WHERE id = ?',
              [equipment.equipment_type_id]
            );
            
            if (!stockRows.length || stockRows[0].available_stock < equipment.quantity) {
              const equipName = stockRows.length > 0 ? stockRows[0].name : 'équipement';
              const available = stockRows.length > 0 ? stockRows[0].available_stock : 0;
              throw createHttpError(400, `Stock insuffisant pour ${equipName}. Disponible: ${available}, Demandé: ${equipment.quantity}`, {
                codeName: 'ValidationError',
                errorType: 'validation'
              });
            }

            // Insert room equipment
            const equipmentId = crypto.randomUUID();
            await connection.execute(
              'INSERT INTO room_equipment (id, room_id, equipment_type_id, quantity) VALUES (?, ?, ?, ?)',
              [equipmentId, id, equipment.equipment_type_id, equipment.quantity]
            );
          }
        }
      }

      const [rows] = await connection.execute(`${BASE_SELECT} WHERE r.id = ? GROUP BY r.id`, [id]);
      updatedRoom = rows[0];
    });

    return res.json(mapRoom(updatedRoom));
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la mise à jour de la salle.'
    });
  }
}

async function deleteRoom(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de salle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    await withTransaction(async (connection) => {
      const [current] = await connection.execute(
        'SELECT id FROM rooms WHERE id = ? FOR UPDATE',
        [id]
      );
      if (!current.length) {
        throw createHttpError(404, 'Salle introuvable.', {
          codeName: 'NotFoundError',
          errorType: 'not_found'
        });
      }

      const [schedules] = await connection.execute(
        'SELECT id FROM schedules WHERE room_id = ? LIMIT 1',
        [id]
      );
      if (schedules.length) {
        throw createHttpError(409, 'Impossible de supprimer la salle : des horaires y sont rattachés.', {
          codeName: 'ConflictError',
          errorType: 'conflict'
        });
      }

      await connection.execute('DELETE FROM rooms WHERE id = ?', [id]);
    });

    return res.status(204).send();
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la suppression de la salle.'
    });
  }
}

async function generateRoomCode(req, res) {
  try {
    const { departmentId, building, floor, roomNumber } = req.body;

    // Validate required fields
    if (!departmentId || !isUuid(departmentId)) {
      throw createHttpError(400, 'Identifiant de département requis et valide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    if (!building || typeof building !== 'string' || building.trim().length === 0) {
      throw createHttpError(400, 'Le bâtiment est requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    if (!roomNumber || typeof roomNumber !== 'string' || roomNumber.trim().length === 0) {
      throw createHttpError(400, 'Le numéro de salle est requis.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Verify department exists
    const depts = await query(
      'SELECT id, code FROM departments WHERE id = ?',
      [departmentId]
    );

    if (!depts.length) {
      throw createHttpError(404, 'Département introuvable.', {
        codeName: 'NotFoundError',
        errorType: 'not_found'
      });
    }

    // Generate code
    const codeGenerator = new CodeGeneratorService(query);
    const code = await codeGenerator.generateRoomCode(
      departmentId,
      building.trim(),
      floor ? floor.trim() : null,
      roomNumber.trim()
    );

    return res.json({
      success: true,
      code,
      message: 'Code de salle généré avec succès.',
      format: FORMAT_DESCRIPTIONS.ROOM_CODE
    });
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec de la génération du code de salle.'
    });
  }
}

async function getRoomEquipment(req, res) {
  try {
    const { id } = req.params;
    if (!isUuid(id)) {
      throw createHttpError(400, 'Identifiant de salle invalide.', {
        codeName: 'ValidationError',
        errorType: 'validation'
      });
    }

    // Get equipment for this room
    const equipment = await query(`
      SELECT 
        re.id,
        re.room_id,
        re.equipment_type_id,
        re.quantity,
        re.purchase_date,
        re.warranty_expiry,
        re.is_functional,
        re.last_maintenance_date,
        et.code,
        et.name,
        et.description,
        et.icon,
        et.total_stock,
        et.available_stock
      FROM room_equipment re
      JOIN equipment_types et ON et.id = re.equipment_type_id
      WHERE re.room_id = ?
      ORDER BY et.name
    `, [id]);

    return res.json(equipment);
  } catch (error) {
    return handleControllerError(res, error, {
      service: SERVICE_NAME,
      defaultMessage: 'Échec du chargement des équipements de la salle.'
    });
  }
}

module.exports = {
  getAllRooms,
  getRoomById,
  createRoom,
  updateRoom,
  deleteRoom,
  generateRoomCode,
  getRoomEquipment
};
