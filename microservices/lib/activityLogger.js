// Activity Logger Middleware
// Logs all critical actions to activity_log table for audit trail

const mysql = require('mysql2/promise');

// Create a separate connection pool for logging to avoid blocking main operations
const logPool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'university',
  waitForConnections: true,
  connectionLimit: 5,
  queueLimit: 0
});

/**
 * Log activity to database
 * @param {Object} params
 * @param {string} params.userId - User performing the action
 * @param {string} params.action - Action performed (e.g., 'CREATE_EXAM', 'UPDATE_GRADE')
 * @param {string} params.entityType - Type of entity (e.g., 'exam', 'grade', 'attendance')
 * @param {string} params.entityId - ID of the entity
 * @param {string} params.description - Human-readable description
 * @param {Object} params.meta - Additional metadata (will be JSON stringified)
 * @param {string} params.ipAddress - IP address of the request
 */
async function logActivity({ userId, action, entityType, entityId, description, meta = {}, ipAddress = null }) {
  try {
    const query = `
      INSERT INTO activity_log (
        id, user_id, action, entity_type, entity_id, 
        description, meta, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
    `;
    
    const crypto = require('crypto');
    const id = crypto.randomUUID();
    
    await logPool.execute(query, [
      id,
      userId || null,
      action,
      entityType,
      entityId || null,
      description,
      JSON.stringify(meta),
      ipAddress
    ]);
    
    console.log(`[ActivityLog] ${action} by user ${userId} on ${entityType} ${entityId}`);
  } catch (error) {
    // Don't throw - logging should never break the main operation
    console.error('[ActivityLog] Failed to log activity:', error.message);
  }
}

/**
 * Express middleware for automatic activity logging
 * Usage: app.use(activityLoggerMiddleware({ actions: ['POST', 'PUT', 'DELETE'] }))
 */
function activityLoggerMiddleware(options = {}) {
  const {
    actions = ['POST', 'PUT', 'PATCH', 'DELETE'], // Methods to log
    exclude = ['/health', '/api/auth/login'], // Paths to exclude
    entityTypeMap = {} // Map routes to entity types
  } = options;

  return async (req, res, next) => {
    // Skip if method not in actions list
    if (!actions.includes(req.method)) {
      return next();
    }

    // Skip excluded paths
    if (exclude.some(path => req.path.startsWith(path))) {
      return next();
    }

    // Capture response
    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);
    
    let responseData = null;
    let isLogged = false;

    const logIfSuccess = async () => {
      if (isLogged) return;
      isLogged = true;

      // Only log successful operations (2xx status codes)
      if (res.statusCode >= 200 && res.statusCode < 300) {
        const userId = req.headers['x-user-id'];
        const ipAddress = req.ip || req.headers['x-forwarded-for'] || req.connection.remoteAddress;
        
        // Determine entity type from route
        let entityType = 'unknown';
        let entityId = null;
        let action = `${req.method}_${req.path.split('/')[2] || 'RESOURCE'}`.toUpperCase();
        let description = `${req.method} ${req.path}`;

        // Parse entity type from URL
        if (req.path.includes('/exams')) {
          entityType = 'exam';
          if (req.method === 'POST') action = 'CREATE_EXAM';
          if (req.method === 'PUT' || req.method === 'PATCH') action = 'UPDATE_EXAM';
          if (req.method === 'DELETE') action = 'DELETE_EXAM';
          entityId = req.params.id || responseData?.exam?.id || responseData?.id;
        } else if (req.path.includes('/grades')) {
          entityType = 'grade';
          if (req.method === 'POST') action = 'CREATE_GRADE';
          if (req.method === 'PUT' || req.method === 'PATCH') action = 'UPDATE_GRADE';
          if (req.method === 'DELETE') action = 'DELETE_GRADE';
          entityId = req.params.id || responseData?.grade?.id || responseData?.id;
        } else if (req.path.includes('/attendance')) {
          entityType = 'attendance';
          if (req.method === 'POST' && req.path.includes('bulk')) action = 'BULK_MARK_ATTENDANCE';
          else if (req.method === 'POST') action = 'MARK_ATTENDANCE';
          entityId = req.params.id || responseData?.id;
        } else if (req.path.includes('/tasks')) {
          entityType = 'task';
          if (req.method === 'POST') action = 'CREATE_TASK';
          if (req.method === 'PUT' || req.method === 'PATCH') action = 'UPDATE_TASK';
          if (req.method === 'DELETE') action = 'DELETE_TASK';
          entityId = req.params.id || responseData?.task?.id || responseData?.id;
        } else if (req.path.includes('/pfe')) {
          entityType = 'pfe';
          if (req.method === 'POST') action = 'CREATE_PFE';
          if (req.method === 'PUT' || req.method === 'PATCH') action = 'UPDATE_PFE';
          if (req.path.includes('defense')) action = 'SCHEDULE_DEFENSE';
          if (req.path.includes('grade')) action = 'GRADE_PFE';
          entityId = req.params.id || req.params.pfeId || responseData?.id;
        }

        // Build description
        if (req.method === 'POST') description = `Created ${entityType}`;
        else if (req.method === 'PUT' || req.method === 'PATCH') description = `Updated ${entityType}`;
        else if (req.method === 'DELETE') description = `Deleted ${entityType}`;

        await logActivity({
          userId,
          action,
          entityType,
          entityId,
          description,
          meta: {
            method: req.method,
            path: req.path,
            body: req.body,
            params: req.params,
            statusCode: res.statusCode
          },
          ipAddress
        });
      }
    };

    res.json = function(data) {
      responseData = data;
      logIfSuccess().catch(err => console.error('[ActivityLog] Logging error:', err));
      return originalJson(data);
    };

    res.send = function(data) {
      try {
        responseData = typeof data === 'string' ? JSON.parse(data) : data;
      } catch (e) {
        responseData = null;
      }
      logIfSuccess().catch(err => console.error('[ActivityLog] Logging error:', err));
      return originalSend(data);
    };

    next();
  };
}

/**
 * Get activity logs for a user
 */
async function getUserActivityLogs(userId, limit = 50, offset = 0) {
  try {
    const [logs] = await logPool.execute(
      `SELECT * FROM activity_log 
       WHERE user_id = ? 
       ORDER BY created_at DESC 
       LIMIT ? OFFSET ?`,
      [userId, limit, offset]
    );
    return logs;
  } catch (error) {
    console.error('[ActivityLog] Failed to get user logs:', error);
    return [];
  }
}

/**
 * Get activity logs for an entity
 */
async function getEntityActivityLogs(entityType, entityId, limit = 50) {
  try {
    const [logs] = await logPool.execute(
      `SELECT al.*, u.first_name, u.last_name, u.email
       FROM activity_log al
       LEFT JOIN users u ON al.user_id = u.id
       WHERE al.entity_type = ? AND al.entity_id = ?
       ORDER BY al.created_at DESC
       LIMIT ?`,
      [entityType, entityId, limit]
    );
    return logs;
  } catch (error) {
    console.error('[ActivityLog] Failed to get entity logs:', error);
    return [];
  }
}

/**
 * Get recent activity logs (admin view)
 */
async function getRecentActivityLogs(limit = 100, offset = 0, filters = {}) {
  try {
    let query = `
      SELECT al.*, u.first_name, u.last_name, u.email
      FROM activity_log al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
    const params = [];

    if (filters.entityType) {
      query += ' AND al.entity_type = ?';
      params.push(filters.entityType);
    }

    if (filters.action) {
      query += ' AND al.action = ?';
      params.push(filters.action);
    }

    if (filters.userId) {
      query += ' AND al.user_id = ?';
      params.push(filters.userId);
    }

    if (filters.startDate) {
      query += ' AND al.created_at >= ?';
      params.push(filters.startDate);
    }

    if (filters.endDate) {
      query += ' AND al.created_at <= ?';
      params.push(filters.endDate);
    }

    query += ' ORDER BY al.created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const [logs] = await logPool.execute(query, params);
    return logs;
  } catch (error) {
    console.error('[ActivityLog] Failed to get recent logs:', error);
    return [];
  }
}

module.exports = {
  logActivity,
  activityLoggerMiddleware,
  getUserActivityLogs,
  getEntityActivityLogs,
  getRecentActivityLogs
};
