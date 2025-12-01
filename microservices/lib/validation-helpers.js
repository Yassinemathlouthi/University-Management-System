/**
 * Validation Helpers
 * Unified validation patterns and utilities for all entity types
 */

/**
 * Standard validation patterns for different entity codes
 */
const VALIDATION_PATTERNS = {
  DEPARTMENT_CODE: /^[A-Z0-9-]{2,10}$/,
  PROGRAM_CODE: /^[A-Z0-9-]{2,12}$/,
  GROUP_CODE: /^[A-Z0-9-]{2,20}$/,
  ROOM_CODE: /^[A-Z0-9-]{2,12}$/,
  SUBJECT_CODE: /^[A-Z0-9-]{2,12}$/,
  LEVEL_CODE: /^[A-Z0-9]{1,3}$/,
  EMAIL: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
  PHONE: /^[\d\s\-\+\(\)]{8,20}$/,
  ACADEMIC_YEAR: /^\d{4}-\d{4}$/,
};

/**
 * Human-readable format descriptions
 */
const FORMAT_DESCRIPTIONS = {
  DEPARTMENT_CODE: '2-10 caractères majuscules, chiffres et tirets (Ex: TI, GC, MECA)',
  PROGRAM_CODE: '2-12 caractères majuscules, chiffres et tirets (Ex: TI-DSI, TC-MECA)',
  GROUP_CODE: '2-20 caractères majuscules, chiffres et tirets (Ex: DSI-L2-A, TC-MECA-L1-B)',
  ROOM_CODE: '2-12 caractères majuscules, chiffres et tirets (Ex: B1-201, LAB-TI-01)',
  SUBJECT_CODE: '2-12 caractères majuscules, chiffres et tirets (Ex: TI-ALGO, MATH-CALC)',
  LEVEL_CODE: '1-3 caractères majuscules et chiffres (Ex: L1, L2, M1)',
  EMAIL: 'Adresse email valide (Ex: user@example.com)',
  PHONE: '8-20 chiffres, espaces, tirets, parenthèses (Ex: +216 12 345 678)',
  ACADEMIC_YEAR: 'Format YYYY-YYYY (Ex: 2024-2025)',
};

/**
 * Validate code format
 * @param {string} code - Code to validate
 * @param {string} type - Type of code (DEPARTMENT_CODE, PROGRAM_CODE, etc.)
 * @returns {object} { valid: boolean, message: string }
 */
function validateCodeFormat(code, type) {
  if (!code || typeof code !== 'string') {
    return {
      valid: false,
      message: 'Le code est requis',
    };
  }

  const pattern = VALIDATION_PATTERNS[type];
  if (!pattern) {
    return {
      valid: false,
      message: `Type de validation inconnu: ${type}`,
    };
  }

  const isValid = pattern.test(code);
  
  return {
    valid: isValid,
    message: isValid 
      ? 'Format valide' 
      : `Format invalide. Attendu: ${FORMAT_DESCRIPTIONS[type]}`,
  };
}

/**
 * Sanitize code: uppercase and remove invalid characters
 * @param {string} code - Code to sanitize
 * @param {number} maxLength - Maximum length (default: 20)
 * @returns {string} Sanitized code
 */
function sanitizeCode(code, maxLength = 20) {
  if (!code) return '';
  
  return String(code)
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .substring(0, maxLength)
    .trim();
}

/**
 * Check if code exists in database (global scope)
 * @param {object} connection - MySQL connection
 * @param {string} tableName - Table name
 * @param {string} code - Code to check
 * @param {string} excludeId - Optional ID to exclude (for updates)
 * @returns {Promise<boolean>}
 */
async function checkCodeExists(connection, tableName, code, excludeId = null) {
  try {
    let query = `SELECT id FROM ${tableName} WHERE code = ?`;
    const params = [code];

    if (excludeId) {
      query += ' AND id != ?';
      params.push(excludeId);
    }

    query += ' LIMIT 1 FOR UPDATE';

    const [rows] = await connection.execute(query, params);
    return rows.length > 0;
  } catch (error) {
    console.error(`Error checking code existence in ${tableName}:`, error);
    throw error;
  }
}

/**
 * Check if code exists within a scope (department or program)
 * @param {object} connection - MySQL connection
 * @param {string} tableName - Table name
 * @param {string} code - Code to check
 * @param {string} scopeField - Scope field name (department_id, program_id, etc.)
 * @param {string} scopeValue - Scope value (department ID, program ID, etc.)
 * @param {string} excludeId - Optional ID to exclude (for updates)
 * @returns {Promise<boolean>}
 */
async function checkCodeExistsInScope(connection, tableName, code, scopeField, scopeValue, excludeId = null) {
  try {
    let query = `SELECT id FROM ${tableName} WHERE code = ? AND ${scopeField} = ?`;
    const params = [code, scopeValue];

    if (excludeId) {
      query += ' AND id != ?';
      params.push(excludeId);
    }

    query += ' LIMIT 1 FOR UPDATE';

    const [rows] = await connection.execute(query, params);
    return rows.length > 0;
  } catch (error) {
    console.error(`Error checking code existence in ${tableName} with scope:`, error);
    throw error;
  }
}

/**
 * Validate required fields
 * @param {object} data - Data object to validate
 * @param {array} requiredFields - Array of required field names
 * @returns {object} { valid: boolean, missingFields: array, message: string }
 */
function validateRequiredFields(data, requiredFields) {
  const missingFields = requiredFields.filter(field => {
    const value = data[field];
    return value === undefined || value === null || value === '';
  });

  return {
    valid: missingFields.length === 0,
    missingFields,
    message: missingFields.length > 0 
      ? `Champs requis manquants: ${missingFields.join(', ')}` 
      : 'Tous les champs requis sont présents',
  };
}

/**
 * Validate numeric range
 * @param {number} value - Value to validate
 * @param {number} min - Minimum value (inclusive)
 * @param {number} max - Maximum value (inclusive)
 * @param {string} fieldName - Field name for error message
 * @returns {object} { valid: boolean, message: string }
 */
function validateNumericRange(value, min, max, fieldName = 'La valeur') {
  if (value === null || value === undefined) {
    return {
      valid: false,
      message: `${fieldName} est requis`,
    };
  }

  const numValue = Number(value);
  
  if (isNaN(numValue)) {
    return {
      valid: false,
      message: `${fieldName} doit être un nombre`,
    };
  }

  if (numValue < min || numValue > max) {
    return {
      valid: false,
      message: `${fieldName} doit être entre ${min} et ${max}`,
    };
  }

  return {
    valid: true,
    message: 'Valide',
  };
}

/**
 * Validate academic year format (YYYY-YYYY)
 * @param {string} year - Academic year string
 * @returns {object} { valid: boolean, message: string }
 */
function validateAcademicYear(year) {
  if (!year) {
    return {
      valid: false,
      message: 'Année académique requise',
    };
  }

  if (!VALIDATION_PATTERNS.ACADEMIC_YEAR.test(year)) {
    return {
      valid: false,
      message: 'Format invalide. Attendu: YYYY-YYYY (Ex: 2024-2025)',
    };
  }

  const [startYear, endYear] = year.split('-').map(Number);
  
  if (endYear !== startYear + 1) {
    return {
      valid: false,
      message: 'L\'année de fin doit être l\'année de début + 1',
    };
  }

  return {
    valid: true,
    message: 'Valide',
  };
}

/**
 * Express middleware for validating request body
 * @param {object} schema - Validation schema
 * @returns {function} Express middleware
 */
function validateRequest(schema) {
  return (req, res, next) => {
    const errors = [];

    // Validate required fields
    if (schema.required) {
      const requiredValidation = validateRequiredFields(req.body, schema.required);
      if (!requiredValidation.valid) {
        errors.push(requiredValidation.message);
      }
    }

    // Validate code format
    if (schema.codeField && schema.codeType) {
      const code = req.body[schema.codeField];
      if (code) {
        const codeValidation = validateCodeFormat(code, schema.codeType);
        if (!codeValidation.valid) {
          errors.push(`${schema.codeField}: ${codeValidation.message}`);
        }
      }
    }

    // Validate numeric ranges
    if (schema.numericFields) {
      schema.numericFields.forEach(({ field, min, max, label }) => {
        const value = req.body[field];
        if (value !== undefined && value !== null && value !== '') {
          const numValidation = validateNumericRange(value, min, max, label);
          if (!numValidation.valid) {
            errors.push(numValidation.message);
          }
        }
      });
    }

    if (errors.length > 0) {
      return res.status(400).json({
        success: false,
        message: 'Erreur de validation',
        errors,
      });
    }

    next();
  };
}

/**
 * Create validation schema helper
 */
function createValidationSchema(options) {
  return {
    required: options.required || [],
    codeField: options.codeField || 'code',
    codeType: options.codeType || 'DEPARTMENT_CODE',
    numericFields: options.numericFields || [],
  };
}

module.exports = {
  VALIDATION_PATTERNS,
  FORMAT_DESCRIPTIONS,
  validateCodeFormat,
  sanitizeCode,
  checkCodeExists,
  checkCodeExistsInScope,
  validateRequiredFields,
  validateNumericRange,
  validateAcademicYear,
  validateRequest,
  createValidationSchema,
};
