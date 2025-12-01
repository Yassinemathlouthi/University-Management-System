// Service Notifications - Controller
const { query } = require('./db');
const { notifyClients } = require('./sse');

// Get user notifications (paginated)
async function getUserNotifications(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    const { page = 1, limit = 20, unreadOnly = false } = req.query;
    const offset = (page - 1) * limit;
    
    let sql = 'SELECT * FROM notifications WHERE user_id = ?';
    const params = [userId];
    
    if (unreadOnly === 'true') {
      sql += ' AND is_read = 0';
    }
    
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit), parseInt(offset));
    
    const notifications = await query(sql, params);
    
    // Get total count
    let countSql = 'SELECT COUNT(*) as total FROM notifications WHERE user_id = ?';
    const countParams = [userId];
    if (unreadOnly === 'true') {
      countSql += ' AND is_read = 0';
    }
    const [countResult] = await query(countSql, countParams);
    
    res.json({
      notifications,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total: countResult.total,
        pages: Math.ceil(countResult.total / limit)
      }
    });
  } catch (error) {
    console.error('Get notifications error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch notifications' });
  }
}

// Create notification (internal use by other services)
async function createNotification(req, res) {
  try {
    const { userId, type, title, body, meta } = req.body;
    
    if (!userId || !title || !body) {
      return res.status(400).json({ error: 'BadRequest', message: 'userId, title, and body are required' });
    }
    
    // Default to 'info' if type is not provided or invalid
    const validTypes = ['info', 'warning', 'error', 'success', 'announcement', 'reminder', 'approval', 'task'];
    const notificationType = validTypes.includes(type) ? type : 'info';
    
    const id = require('crypto').randomUUID();
    const metaJson = meta ? JSON.stringify(meta) : null;
    
    // Insert without meta column if it doesn't exist, or adjust column name
    await query(
      `INSERT INTO notifications (id, user_id, type, title, message, is_read, created_at) 
       VALUES (?, ?, ?, ?, ?, 0, NOW())`,
      [id, userId, notificationType, title, body]
    );
    
    const created = await query('SELECT * FROM notifications WHERE id = ?', [id]);
    
    // Notify SSE clients
    notifyClients(userId, created[0]);
    
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Create notification error:', error);
    console.error('Error details:', error.message);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notification' });
  }
}

// Mark notification(s) as read
async function markAsRead(req, res) {
  try {
    const { id } = req.params;
    const userId = req.headers['x-user-id'];
    
    if (id === 'all') {
      // Mark all as read
      await query('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0', [userId]);
      res.json({ message: 'All notifications marked as read' });
    } else {
      // Mark single notification as read
      await query('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?', [id, userId]);
      const updated = await query('SELECT * FROM notifications WHERE id = ?', [id]);
      res.json(updated[0]);
    }
  } catch (error) {
    console.error('Mark as read error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to mark as read' });
  }
}

// Get unread count
async function getUnreadCount(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    const [result] = await query(
      'SELECT COUNT(*) as count FROM notifications WHERE user_id = ? AND is_read = 0',
      [userId]
    );
    res.json({ count: result.count });
  } catch (error) {
    console.error('Get unread count error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get unread count' });
  }
}

module.exports = {
  getUserNotifications,
  createNotification,
  markAsRead,
  getUnreadCount,
  // Specialty request notification helpers
  notifyRequestSubmitted,
  notifyRequestApproved,
  notifyRequestRejected,
  notifyRequestUnderReview,
  notifyPeriodOpening,
  notifyPeriodClosing,
  notifyAlternateAssigned,
  // Bulk notifications
  sendBulkNotifications,
  // Notification preferences
  getNotificationPreferences,
  updateNotificationPreferences,
  // Activity logs
  getActivityLogs,
  getUserActivityLog,
  getEntityActivityLog,
  // Notification templates
  getNotificationTemplates,
  createNotificationTemplate,
  updateNotificationTemplate,
  deleteNotificationTemplate
};

/**
 * Notify student that their specialty request was submitted
 * POST /api/notifications/specialty-request/submitted
 */
async function notifyRequestSubmitted(req, res) {
  try {
    const { userId, requestId, preferredProgram, alternateProgram } = req.body;

    const notification = {
      id: require('crypto').randomUUID(),
      user_id: userId,
      type: 'specialty_request_submitted',
      title: 'Demande de spécialité soumise',
      body: `Votre demande de spécialité a été soumise avec succès. Choix préféré: ${preferredProgram}`,
      meta: JSON.stringify({ requestId, preferredProgram, alternateProgram }),
      is_read: 0,
      created_at: new Date()
    };

    await query(
      `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [notification.id, notification.user_id, notification.type, notification.title, 
       notification.body, notification.meta, notification.is_read, notification.created_at]
    );

    notifyClients(userId, notification);
    res.json({ success: true, notification });
  } catch (error) {
    console.error('Notify request submitted error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notification' });
  }
}

/**
 * Notify student that their request was approved
 * POST /api/notifications/specialty-request/approved
 */
async function notifyRequestApproved(req, res) {
  try {
    const { userId, requestId, assignedProgram, evaluatorName } = req.body;

    const notification = {
      id: require('crypto').randomUUID(),
      user_id: userId,
      type: 'specialty_request_approved',
      title: 'Demande de spécialité approuvée',
      body: `Félicitations! Votre demande a été approuvée. Vous êtes assigné à: ${assignedProgram}`,
      meta: JSON.stringify({ requestId, assignedProgram, evaluatorName }),
      is_read: 0,
      created_at: new Date()
    };

    await query(
      `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [notification.id, notification.user_id, notification.type, notification.title, 
       notification.body, notification.meta, notification.is_read, notification.created_at]
    );

    notifyClients(userId, notification);
    res.json({ success: true, notification });
  } catch (error) {
    console.error('Notify approved error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notification' });
  }
}

/**
 * Notify student that their request was rejected
 * POST /api/notifications/specialty-request/rejected
 */
async function notifyRequestRejected(req, res) {
  try {
    const { userId, requestId, reason, evaluatorName } = req.body;

    const notification = {
      id: require('crypto').randomUUID(),
      user_id: userId,
      type: 'specialty_request_rejected',
      title: 'Demande de spécialité rejetée',
      body: `Votre demande de spécialité a été rejetée. Raison: ${reason || 'Non spécifiée'}`,
      meta: JSON.stringify({ requestId, reason, evaluatorName }),
      is_read: 0,
      created_at: new Date()
    };

    await query(
      `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [notification.id, notification.user_id, notification.type, notification.title, 
       notification.body, notification.meta, notification.is_read, notification.created_at]
    );

    notifyClients(userId, notification);
    res.json({ success: true, notification });
  } catch (error) {
    console.error('Notify rejected error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notification' });
  }
}

/**
 * Notify student that their request is under review
 * POST /api/notifications/specialty-request/under-review
 */
async function notifyRequestUnderReview(req, res) {
  try {
    const { userId, requestId, reviewerName } = req.body;

    const notification = {
      id: require('crypto').randomUUID(),
      user_id: userId,
      type: 'specialty_request_under_review',
      title: 'Demande en cours d\'évaluation',
      body: `Votre demande de spécialité est actuellement en cours d'évaluation${reviewerName ? ' par ' + reviewerName : ''}.`,
      meta: JSON.stringify({ requestId, reviewerName }),
      is_read: 0,
      created_at: new Date()
    };

    await query(
      `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [notification.id, notification.user_id, notification.type, notification.title, 
       notification.body, notification.meta, notification.is_read, notification.created_at]
    );

    notifyClients(userId, notification);
    res.json({ success: true, notification });
  } catch (error) {
    console.error('Notify under review error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notification' });
  }
}

/**
 * Notify students that specialty request period is opening
 * POST /api/notifications/specialty-request/period-opening
 */
async function notifyPeriodOpening(req, res) {
  try {
    const { userIds, academicYear, startDate, endDate } = req.body;

    if (!userIds || !Array.isArray(userIds)) {
      return res.status(400).json({ error: 'ValidationError', message: 'userIds array required' });
    }

    const notifications = [];
    for (const userId of userIds) {
      const notification = {
        id: require('crypto').randomUUID(),
        user_id: userId,
        type: 'specialty_period_opening',
        title: 'Période de demande de spécialité ouverte',
        body: `La période de demande de spécialité pour ${academicYear} est maintenant ouverte jusqu'au ${new Date(endDate).toLocaleDateString('fr-FR')}.`,
        meta: JSON.stringify({ academicYear, startDate, endDate }),
        is_read: 0,
        created_at: new Date()
      };

      await query(
        `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [notification.id, notification.user_id, notification.type, notification.title, 
         notification.body, notification.meta, notification.is_read, notification.created_at]
      );

      notifyClients(userId, notification);
      notifications.push(notification);
    }

    res.json({ success: true, count: notifications.length, notifications });
  } catch (error) {
    console.error('Notify period opening error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notifications' });
  }
}

/**
 * Notify students that specialty request period is closing
 * POST /api/notifications/specialty-request/period-closing
 */
async function notifyPeriodClosing(req, res) {
  try {
    const { userIds, academicYear, endDate } = req.body;

    if (!userIds || !Array.isArray(userIds)) {
      return res.status(400).json({ error: 'ValidationError', message: 'userIds array required' });
    }

    const notifications = [];
    for (const userId of userIds) {
      const notification = {
        id: require('crypto').randomUUID(),
        user_id: userId,
        type: 'specialty_period_closing',
        title: 'Période de demande bientôt fermée',
        body: `La période de demande de spécialité pour ${academicYear} se termine le ${new Date(endDate).toLocaleDateString('fr-FR')}. N'oubliez pas de soumettre votre demande!`,
        meta: JSON.stringify({ academicYear, endDate }),
        is_read: 0,
        created_at: new Date()
      };

      await query(
        `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [notification.id, notification.user_id, notification.type, notification.title, 
         notification.body, notification.meta, notification.is_read, notification.created_at]
      );

      notifyClients(userId, notification);
      notifications.push(notification);
    }

    res.json({ success: true, count: notifications.length, notifications });
  } catch (error) {
    console.error('Notify period closing error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notifications' });
  }
}

/**
 * Notify student that they were assigned their alternate choice
 * POST /api/notifications/specialty-request/alternate-assigned
 */
async function notifyAlternateAssigned(req, res) {
  try {
    const { userId, requestId, alternateProgram, reason } = req.body;

    const notification = {
      id: require('crypto').randomUUID(),
      user_id: userId,
      type: 'specialty_alternate_assigned',
      title: 'Assignation au choix alternatif',
      body: `Vous avez été assigné à votre choix alternatif: ${alternateProgram}. ${reason || ''}`,
      meta: JSON.stringify({ requestId, alternateProgram, reason }),
      is_read: 0,
      created_at: new Date()
    };

    await query(
      `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [notification.id, notification.user_id, notification.type, notification.title, 
       notification.body, notification.meta, notification.is_read, notification.created_at]
    );

    notifyClients(userId, notification);
    res.json({ success: true, notification });
  } catch (error) {
    console.error('Notify alternate assigned error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create notification' });
  }
}

// ============ BULK NOTIFICATION SYSTEM ============

/**
 * Send bulk notifications to multiple users (admin only)
 * POST /api/notifications/bulk
 */
async function sendBulkNotifications(req, res) {
  try {
    const { targetType, targetIds, type, title, body, meta } = req.body;
    const senderId = req.headers['x-user-id'];
    
    if (!targetType || !type || !title || !body) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'targetType, type, title, and body are required' 
      });
    }

    let userIds = [];

    // Determine user IDs based on target type
    switch (targetType) {
      case 'all':
        // All active users
        const allUsers = await query('SELECT id FROM users WHERE status = "active"');
        userIds = allUsers.map(u => u.id);
        break;

      case 'role':
        // Users with specific role
        if (!targetIds || targetIds.length === 0) {
          return res.status(400).json({ error: 'BadRequest', message: 'targetIds required for role target' });
        }
        const roleUsers = await query(
          `SELECT DISTINCT u.id FROM users u WHERE u.role IN (?) AND u.status = "active"`,
          [targetIds]
        );
        userIds = roleUsers.map(u => u.id);
        break;

      case 'department':
        // Students in specific departments
        if (!targetIds || targetIds.length === 0) {
          return res.status(400).json({ error: 'BadRequest', message: 'targetIds required for department target' });
        }
        const deptUsers = await query(
          `SELECT DISTINCT s.user_id FROM students s 
           INNER JOIN programs p ON s.program_id = p.id
           WHERE p.department_id IN (?)`,
          [targetIds]
        );
        userIds = deptUsers.map(u => u.user_id);
        break;

      case 'program':
        // Students in specific programs
        if (!targetIds || targetIds.length === 0) {
          return res.status(400).json({ error: 'BadRequest', message: 'targetIds required for program target' });
        }
        const progUsers = await query(
          `SELECT DISTINCT user_id FROM students WHERE program_id IN (?)`,
          [targetIds]
        );
        userIds = progUsers.map(u => u.user_id);
        break;

      case 'users':
        // Specific user IDs
        if (!targetIds || targetIds.length === 0) {
          return res.status(400).json({ error: 'BadRequest', message: 'targetIds required for users target' });
        }
        userIds = targetIds;
        break;

      default:
        return res.status(400).json({ 
          error: 'BadRequest', 
          message: 'Invalid targetType. Use: all, role, department, program, or users' 
        });
    }

    // Create notifications for all users
    const notifications = [];
    const crypto = require('crypto');
    const metaWithSender = JSON.stringify({ ...JSON.parse(meta || '{}'), sender_id: senderId });

    for (const userId of userIds) {
      const id = crypto.randomUUID();
      await query(
        `INSERT INTO notifications (id, user_id, type, title, message, meta, is_read, created_at) 
         VALUES (?, ?, ?, ?, ?, ?, 0, NOW())`,
        [id, userId, type, title, body, metaWithSender]
      );
      
      const [created] = await query('SELECT * FROM notifications WHERE id = ?', [id]);
      notifications.push(created[0]);
      
      // Notify SSE client
      notifyClients(userId, created[0]);
    }

    // Log the bulk notification
    const { logActivity } = require('../lib/activityLogger');
    await logActivity({
      userId: senderId,
      action: 'SEND_BULK_NOTIFICATION',
      entityType: 'notification',
      entityId: null,
      description: `Sent bulk notification to ${userIds.length} users`,
      meta: { targetType, targetIds, type, title, recipientCount: userIds.length }
    });

    res.status(201).json({
      success: true,
      message: `Bulk notification sent to ${userIds.length} users`,
      recipientCount: userIds.length,
      notifications: notifications.slice(0, 10) // Return first 10 as sample
    });
  } catch (error) {
    console.error('Send bulk notifications error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to send bulk notifications' });
  }
}

// ============ NOTIFICATION PREFERENCES ============

/**
 * Get user notification preferences
 * GET /api/notifications/preferences
 */
async function getNotificationPreferences(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    
    const prefs = await query('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]);
    
    if (prefs.length === 0) {
      // Return default preferences
      return res.json({
        user_id: userId,
        email_enabled: true,
        push_enabled: true,
        sms_enabled: false,
        notification_types: JSON.stringify(['all']),
        quiet_hours_start: null,
        quiet_hours_end: null,
        digest_frequency: 'instant'
      });
    }
    
    res.json(prefs[0]);
  } catch (error) {
    console.error('Get notification preferences error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch preferences' });
  }
}

/**
 * Update user notification preferences
 * PUT /api/notifications/preferences
 */
async function updateNotificationPreferences(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    const { 
      email_enabled, 
      push_enabled, 
      sms_enabled, 
      notification_types, 
      quiet_hours_start, 
      quiet_hours_end, 
      digest_frequency 
    } = req.body;
    
    // Check if preferences exist
    const existing = await query('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]);
    
    const notificationTypesJson = JSON.stringify(notification_types || ['all']);
    
    if (existing.length === 0) {
      // Insert new preferences
      await query(
        `INSERT INTO notification_preferences 
         (user_id, email_enabled, push_enabled, sms_enabled, notification_types, 
          quiet_hours_start, quiet_hours_end, digest_frequency) 
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [userId, email_enabled !== false, push_enabled !== false, sms_enabled === true, 
         notificationTypesJson, quiet_hours_start, quiet_hours_end, digest_frequency || 'instant']
      );
    } else {
      // Update existing preferences
      await query(
        `UPDATE notification_preferences SET 
         email_enabled = ?, push_enabled = ?, sms_enabled = ?, notification_types = ?,
         quiet_hours_start = ?, quiet_hours_end = ?, digest_frequency = ?
         WHERE user_id = ?`,
        [email_enabled !== false, push_enabled !== false, sms_enabled === true, 
         notificationTypesJson, quiet_hours_start, quiet_hours_end, digest_frequency || 'instant', userId]
      );
    }
    
    const updated = await query('SELECT * FROM notification_preferences WHERE user_id = ?', [userId]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Update notification preferences error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update preferences' });
  }
}

// ============ ACTIVITY LOG ENDPOINTS ============

/**
 * Get activity logs (admin only)
 * GET /api/activity-logs
 */
async function getActivityLogs(req, res) {
  try {
    const { 
      limit = 100, 
      offset = 0, 
      entityType, 
      action, 
      userId, 
      startDate, 
      endDate 
    } = req.query;
    
    const { getRecentActivityLogs } = require('../lib/activityLogger');
    
    const logs = await getRecentActivityLogs(
      parseInt(limit), 
      parseInt(offset),
      { entityType, action, userId, startDate, endDate }
    );
    
    res.json({ logs, count: logs.length });
  } catch (error) {
    console.error('Get activity logs error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch activity logs' });
  }
}

/**
 * Get activity logs for specific user
 * GET /api/activity-logs/user/:userId
 */
async function getUserActivityLog(req, res) {
  try {
    const { userId } = req.params;
    const { limit = 50, offset = 0 } = req.query;
    
    const { getUserActivityLogs } = require('../lib/activityLogger');
    const logs = await getUserActivityLogs(userId, parseInt(limit), parseInt(offset));
    
    res.json({ logs, count: logs.length });
  } catch (error) {
    console.error('Get user activity log error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch user activity logs' });
  }
}

/**
 * Get activity logs for specific entity
 * GET /api/activity-logs/entity/:entityType/:entityId
 */
async function getEntityActivityLog(req, res) {
  try {
    const { entityType, entityId } = req.params;
    const { limit = 50 } = req.query;
    
    const { getEntityActivityLogs } = require('../lib/activityLogger');
    const logs = await getEntityActivityLogs(entityType, entityId, parseInt(limit));
    
    res.json({ logs, count: logs.length });
  } catch (error) {
    console.error('Get entity activity log error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch entity activity logs' });
  }
}

// ============ NOTIFICATION TEMPLATES ============

/**
 * Get all notification templates (admin)
 * GET /api/notifications/templates
 */
async function getNotificationTemplates(req, res) {
  try {
    const { category, isActive } = req.query;
    
    let sql = 'SELECT * FROM notification_templates WHERE 1=1';
    const params = [];
    
    if (category) {
      sql += ' AND category = ?';
      params.push(category);
    }
    
    if (isActive !== undefined) {
      sql += ' AND is_active = ?';
      params.push(isActive === 'true' ? 1 : 0);
    }
    
    sql += ' ORDER BY category, name';
    
    const templates = await query(sql, params);
    res.json(templates);
  } catch (error) {
    console.error('Get notification templates error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch templates' });
  }
}

/**
 * Create notification template (admin)
 * POST /api/notifications/templates
 */
async function createNotificationTemplate(req, res) {
  try {
    const { 
      code, name, category, title_template, body_template, 
      default_type, default_priority, variables, is_active 
    } = req.body;
    
    if (!code || !name || !title_template || !body_template) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'code, name, title_template, and body_template are required' 
      });
    }
    
    const id = require('crypto').randomUUID();
    const variablesJson = JSON.stringify(variables || []);
    
    await query(
      `INSERT INTO notification_templates 
       (id, code, name, category, title_template, body_template, default_type, default_priority, variables, is_active) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, code, name, category, title_template, body_template, default_type, default_priority, variablesJson, is_active !== false]
    );
    
    const created = await query('SELECT * FROM notification_templates WHERE id = ?', [id]);
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Create notification template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create template' });
  }
}

/**
 * Update notification template (admin)
 * PUT /api/notifications/templates/:id
 */
async function updateNotificationTemplate(req, res) {
  try {
    const { id } = req.params;
    const { 
      name, category, title_template, body_template, 
      default_type, default_priority, variables, is_active 
    } = req.body;
    
    const variablesJson = variables ? JSON.stringify(variables) : null;
    
    const updates = [];
    const params = [];
    
    if (name) { updates.push('name = ?'); params.push(name); }
    if (category) { updates.push('category = ?'); params.push(category); }
    if (title_template) { updates.push('title_template = ?'); params.push(title_template); }
    if (body_template) { updates.push('body_template = ?'); params.push(body_template); }
    if (default_type) { updates.push('default_type = ?'); params.push(default_type); }
    if (default_priority) { updates.push('default_priority = ?'); params.push(default_priority); }
    if (variablesJson) { updates.push('variables = ?'); params.push(variablesJson); }
    if (is_active !== undefined) { updates.push('is_active = ?'); params.push(is_active ? 1 : 0); }
    
    if (updates.length === 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'No fields to update' });
    }
    
    params.push(id);
    await query(`UPDATE notification_templates SET ${updates.join(', ')} WHERE id = ?`, params);
    
    const updated = await query('SELECT * FROM notification_templates WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Update notification template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update template' });
  }
}

/**
 * Delete notification template (admin)
 * DELETE /api/notifications/templates/:id
 */
async function deleteNotificationTemplate(req, res) {
  try {
    const { id } = req.params;
    await query('DELETE FROM notification_templates WHERE id = ?', [id]);
    res.status(204).send();
  } catch (error) {
    console.error('Delete notification template error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to delete template' });
  }
}


