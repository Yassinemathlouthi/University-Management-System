const crypto = require('crypto');

function createHttpError(status, message, meta = {}) {
  const error = new Error(message || 'Erreur inconnue');
  error.status = status;
  Object.assign(error, meta);
  return error;
}

function handleControllerError(res, error, { service, defaultMessage }) {
  console.error(`[${service}] Controller error:`, error);

  const status = error.status || 500;
  const response = {
    error: error.codeName || error.name || 'InternalError',
    message: error.message || defaultMessage,
    service,
    errorType: error.errorType || (status >= 500 ? 'internal' : 'unknown'),
    details: error.details,
  };

  if (!response.message) {
    response.message = defaultMessage;
  }

  return res.status(status).json(response);
}

function parsePaginationParams(query = {}, { defaultPageSize = 25, maxPageSize = 100 } = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1);
  const pageSizeRaw = Number.parseInt(query.pageSize || query.perPage, 10);
  const pageSize = Math.min(maxPageSize, Math.max(1, pageSizeRaw || defaultPageSize));
  const offset = (page - 1) * pageSize;

  return { page, pageSize, offset };
}

function sanitizeSearchTerm(term) {
  if (typeof term !== 'string') {
    return '';
  }
  return term.trim().replace(/[%_]/g, '');
}

function sanitizeString(value) {
  if (value === undefined || value === null) {
    return '';
  }
  return String(value).trim();
}

function isUuid(value) {
  if (typeof value !== 'string') {
    return false;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return false;
  }
  if (trimmed.length === 36) {
    // Accept all UUID versions (v1, v2, v3, v4, v5) - not just v4
    return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(trimmed);
  }
  return false;
}

function ensureUuid(value) {
  if (isUuid(value)) {
    return value.trim();
  }
  throw createHttpError(400, 'Identifiant invalide.', {
    codeName: 'ValidationError',
    errorType: 'validation'
  });
}

function generateUuid() {
  return crypto.randomUUID();
}

module.exports = {
  createHttpError,
  handleControllerError,
  parsePaginationParams,
  sanitizeSearchTerm,
  sanitizeString,
  isUuid,
  ensureUuid,
  generateUuid
};
