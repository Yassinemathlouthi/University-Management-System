// Service Messaging - Controller
const { query } = require('./db');

// Get user's message threads
async function getUserThreads(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    
    const threads = await query(`
      SELECT 
        t.*,
        CONCAT(u.first_name, ' ', u.last_name) as created_by_name,
        (SELECT COUNT(*) FROM messages WHERE thread_id = t.id) as message_count,
        (SELECT COUNT(*) FROM messages 
         WHERE thread_id = t.id 
         AND sender_id != ? 
         AND is_read = 0) as unread_count,
        (SELECT content FROM messages WHERE thread_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT created_at FROM messages WHERE thread_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message_at
      FROM message_threads t
      JOIN message_participants mp ON t.id = mp.thread_id
      LEFT JOIN users u ON t.created_by = u.id
      WHERE mp.user_id = ?
      ORDER BY COALESCE(last_message_at, t.created_at) DESC
    `, [userId, userId]);
    
    res.json(threads);
  } catch (error) {
    console.error('Get user threads error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch threads' });
  }
}

// Create new thread
async function createThread(req, res) {
  try {
    const { subject, participantEmails } = req.body;
    const createdBy = req.headers['x-user-id'];
    
    if (!subject || !participantEmails || !Array.isArray(participantEmails)) {
      return res.status(400).json({ error: 'BadRequest', message: 'subject and participantEmails array are required' });
    }
    
    // Convert emails to user IDs
    const participantIds = [];
    for (const email of participantEmails) {
      const users = await query('SELECT id FROM users WHERE email = ?', [email]);
      if (users.length > 0) {
        participantIds.push(users[0].id);
      } else {
        console.warn(`User with email ${email} not found`);
      }
    }
    
    if (participantIds.length === 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'No valid recipients found' });
    }
    
    const threadId = require('crypto').randomUUID();
    
    // Create thread
    await query(
      'INSERT INTO message_threads (id, subject, created_by, created_at) VALUES (?, ?, ?, NOW())',
      [threadId, subject, createdBy]
    );
    
    // Add creator as participant
    const allParticipants = [...new Set([createdBy, ...participantIds])];
    
    // Add all participants
    for (const userId of allParticipants) {
      const participantId = require('crypto').randomUUID();
      await query(
        'INSERT INTO message_participants (id, thread_id, user_id) VALUES (?, ?, ?)',
        [participantId, threadId, userId]
      );
    }
    
    const created = await query('SELECT * FROM message_threads WHERE id = ?', [threadId]);
    res.status(201).json({ threadId: created[0].id, ...created[0] });
  } catch (error) {
    console.error('Create thread error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create thread' });
  }
}

// Get messages in a thread
async function getThreadMessages(req, res) {
  try {
    const { id } = req.params;
    const userId = req.headers['x-user-id'];
    
    // Verify user is participant
    const participants = await query(
      'SELECT * FROM message_participants WHERE thread_id = ? AND user_id = ?',
      [id, userId]
    );
    
    if (participants.length === 0) {
      return res.status(403).json({ error: 'Forbidden', message: 'Not a participant in this thread' });
    }
    
    const messages = await query(`
      SELECT 
        m.*,
        CONCAT(u.first_name, ' ', u.last_name) as sender_name,
        u.email as sender_email
      FROM messages m
      LEFT JOIN users u ON m.sender_id = u.id
      WHERE m.thread_id = ?
      ORDER BY m.created_at ASC
    `, [id]);
    
    // Fix field name: body -> content for frontend compatibility
    const formattedMessages = messages.map(msg => ({
      ...msg,
      content: msg.body || msg.content
    }));
    
    res.json(formattedMessages);
  } catch (error) {
    console.error('Get thread messages error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch messages' });
  }
}

// Send message in thread
async function sendMessage(req, res) {
  try {
    const { id } = req.params;
    const { content, body } = req.body;
    const senderId = req.headers['x-user-id'];
    
    const messageContent = content || body;
    
    if (!messageContent) {
      return res.status(400).json({ error: 'BadRequest', message: 'content or body is required' });
    }
    
    // Verify user is participant
    const participants = await query(
      'SELECT * FROM message_participants WHERE thread_id = ? AND user_id = ?',
      [id, senderId]
    );
    
    if (participants.length === 0) {
      return res.status(403).json({ error: 'Forbidden', message: 'Not a participant in this thread' });
    }
    
    const messageId = require('crypto').randomUUID();
    
    await query(
      'INSERT INTO messages (id, thread_id, sender_id, content, is_read, created_at) VALUES (?, ?, ?, ?, 0, NOW())',
      [messageId, id, senderId, messageContent]
    );
    
    // Update thread updated_at
    await query('UPDATE message_threads SET updated_at = NOW() WHERE id = ?', [id]);
    
    // Get sender info for notification
    const senderInfo = await query('SELECT first_name, last_name FROM users WHERE id = ?', [senderId]);
    const senderName = senderInfo.length > 0 ? `${senderInfo[0].first_name} ${senderInfo[0].last_name}` : 'Un utilisateur';
    
    // Get thread info
    const threadInfo = await query('SELECT subject FROM message_threads WHERE id = ?', [id]);
    const threadSubject = threadInfo.length > 0 ? threadInfo[0].subject : 'Discussion';
    
    // Notify all other participants
    const allParticipants = await query(
      'SELECT user_id FROM message_participants WHERE thread_id = ? AND user_id != ?',
      [id, senderId]
    );
    
    // Send notification to each participant
    const axios = require('axios');
    const NOTIFICATIONS_URL = 'http://localhost:5013';
    
    for (const participant of allParticipants) {
      try {
        await axios.post(`${NOTIFICATIONS_URL}/api/notifications`, {
          userId: participant.user_id,
          type: 'new_message',
          title: `Nouveau message de ${senderName}`,
          body: `${threadSubject}: ${messageContent.substring(0, 100)}${messageContent.length > 100 ? '...' : ''}`,
          meta: JSON.stringify({ threadId: id, messageId, senderId })
        }, { timeout: 3000 });
      } catch (notifError) {
        console.warn(`Failed to send notification to ${participant.user_id}:`, notifError.message);
      }
    }
    
    const created = await query('SELECT * FROM messages WHERE id = ?', [messageId]);
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('Send message error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to send message' });
  }
}

// Mark message as read
async function markMessageAsRead(req, res) {
  try {
    const { id } = req.params;
    const userId = req.headers['x-user-id'];
    
    // Get message and verify user is recipient
    const message = await query('SELECT * FROM messages WHERE id = ?', [id]);
    
    if (message.length === 0) {
      return res.status(404).json({ error: 'NotFound', message: 'Message not found' });
    }
    
    // Verify user is participant (not the sender)
    if (message[0].sender_id === userId) {
      return res.status(400).json({ error: 'BadRequest', message: 'Cannot mark own message as read' });
    }
    
    await query('UPDATE messages SET is_read = 1 WHERE id = ?', [id]);
    const updated = await query('SELECT * FROM messages WHERE id = ?', [id]);
    res.json(updated[0]);
  } catch (error) {
    console.error('Mark message as read error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to mark as read' });
  }
}

// Mark all messages in thread as read
async function markThreadAsRead(req, res) {
  try {
    const { id } = req.params;
    const userId = req.headers['x-user-id'];
    
    // Update all messages in thread where user is not the sender
    await query(
      'UPDATE messages SET is_read = 1 WHERE thread_id = ? AND sender_id != ? AND is_read = 0',
      [id, userId]
    );
    
    res.json({ message: 'All messages marked as read' });
  } catch (error) {
    console.error('Mark thread as read error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to mark thread as read' });
  }
}

// Get thread participants
async function getThreadParticipants(req, res) {
  try {
    const { id } = req.params;
    
    const participants = await query(`
      SELECT 
        mp.*,
        CONCAT(u.first_name, ' ', u.last_name) as name,
        u.email,
        r.name as role_name
      FROM message_participants mp
      JOIN users u ON mp.user_id = u.id
      LEFT JOIN user_roles ur ON u.id = ur.user_id
      LEFT JOIN roles r ON ur.role_id = r.id
      WHERE mp.thread_id = ?
    `, [id]);
    
    res.json(participants);
  } catch (error) {
    console.error('Get thread participants error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch participants' });
  }
}

// Get conversations by role (admin view with tabs)
async function getConversationsByRole(req, res) {
  try {
    const { role, limit = 50, offset = 0 } = req.query;
    const adminUserId = req.headers['x-user-id'];

    if (!role) {
      return res.status(400).json({ error: 'BadRequest', message: 'role query parameter required (admin_student, admin_teacher, admin_staff)' });
    }

    // Validate role
    const validRoles = ['admin_student', 'admin_teacher', 'admin_staff', 'teacher_student', 'general'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'Invalid role. Valid values: admin_student, admin_teacher, admin_staff, teacher_student, general' 
      });
    }

    // Get threads filtered by conversation_type
    const threads = await query(`
      SELECT 
        t.id,
        t.subject,
        t.conversation_type,
        t.created_by,
        t.created_at,
        CONCAT(creator.first_name, ' ', creator.last_name) as created_by_name,
        creator.email as created_by_email,
        (SELECT COUNT(*) FROM messages WHERE thread_id = t.id) as message_count,
        (SELECT COUNT(*) FROM messages 
         WHERE thread_id = t.id 
         AND sender_id != ? 
         AND is_read = 0) as unread_count,
        (SELECT content FROM messages WHERE thread_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message,
        (SELECT created_at FROM messages WHERE thread_id = t.id ORDER BY created_at DESC LIMIT 1) as last_message_at,
        (SELECT GROUP_CONCAT(CONCAT(u.first_name, ' ', u.last_name) SEPARATOR ', ')
         FROM message_participants mp
         JOIN users u ON mp.user_id = u.id
         WHERE mp.thread_id = t.id AND mp.user_id != t.created_by
         LIMIT 5) as other_participants
      FROM message_threads t
      JOIN message_participants mp ON t.id = mp.thread_id
      LEFT JOIN users creator ON t.created_by = creator.id
      WHERE mp.user_id = ?
      AND (t.conversation_type = ? OR t.conversation_type IS NULL)
      GROUP BY t.id
      ORDER BY COALESCE(last_message_at, t.created_at) DESC
      LIMIT ? OFFSET ?
    `, [adminUserId, adminUserId, role, parseInt(limit), parseInt(offset)]);

    // Get total count
    const countResult = await query(`
      SELECT COUNT(DISTINCT t.id) as total
      FROM message_threads t
      JOIN message_participants mp ON t.id = mp.thread_id
      WHERE mp.user_id = ?
      AND (t.conversation_type = ? OR t.conversation_type IS NULL)
    `, [adminUserId, role]);

    res.json({
      role,
      threads,
      pagination: {
        total: countResult[0].total,
        limit: parseInt(limit),
        offset: parseInt(offset)
      }
    });
  } catch (error) {
    console.error('Get conversations by role error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch conversations by role' });
  }
}

// Get users by role for messaging (admin can select recipient by role)
async function getUsersByRole(req, res) {
  try {
    const { role, search = '', limit = 50 } = req.query;

    if (!role) {
      return res.status(400).json({ error: 'BadRequest', message: 'role query parameter required (student, teacher, staff)' });
    }

    // Map role to database role names
    const roleMap = {
      'student': 'student',
      'teacher': 'teacher',
      'staff': 'staff',
      'enseignant': 'teacher',
      'etudiant': 'student',
      'personnel': 'staff'
    };

    const dbRole = roleMap[role.toLowerCase()];

    if (!dbRole) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'Invalid role. Valid values: student, teacher, staff' 
      });
    }

    // Get users with the specified role
    let sqlQuery = `
      SELECT 
        u.id,
        u.email,
        u.first_name,
        u.last_name,
        u.role,
        CASE 
          WHEN u.role = 'student' THEN s.enrollment_no
          WHEN u.role = 'teacher' THEN t.specialization
          ELSE NULL
        END as extra_info,
        CASE
          WHEN u.role = 'student' THEN p.name
          ELSE d.name
        END as department_or_program
      FROM users u
      LEFT JOIN students s ON u.id = s.user_id AND u.role = 'student'
      LEFT JOIN teachers t ON u.id = t.user_id AND u.role = 'teacher'
      LEFT JOIN programs p ON s.program_id = p.id
      LEFT JOIN departments d ON t.department_id = d.id
      WHERE u.role = ?
      AND u.status = 'active'
    `;

    const params = [dbRole];

    if (search) {
      sqlQuery += ` AND (
        u.first_name LIKE ? 
        OR u.last_name LIKE ? 
        OR u.email LIKE ?
        OR (u.role = 'student' AND s.enrollment_no LIKE ?)
      )`;
      const searchPattern = `%${search}%`;
      params.push(searchPattern, searchPattern, searchPattern, searchPattern);
    }

    sqlQuery += ` ORDER BY u.last_name, u.first_name LIMIT ?`;
    params.push(parseInt(limit));

    const users = await query(sqlQuery, params);

    res.json({
      role: dbRole,
      users: users.map(u => ({
        id: u.id,
        email: u.email,
        firstName: u.first_name,
        lastName: u.last_name,
        fullName: `${u.first_name} ${u.last_name}`,
        role: u.role,
        extraInfo: u.extra_info,
        departmentOrProgram: u.department_or_program
      })),
      count: users.length
    });
  } catch (error) {
    console.error('Get users by role error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch users by role' });
  }
}

// Create thread with role tagging
async function createThreadWithRole(req, res) {
  try {
    const { subject, participantEmails, conversationType } = req.body;
    const createdBy = req.headers['x-user-id'];
    
    if (!subject || !participantEmails || !Array.isArray(participantEmails)) {
      return res.status(400).json({ error: 'BadRequest', message: 'subject and participantEmails array are required' });
    }

    // Validate conversation type
    const validTypes = ['admin_student', 'admin_teacher', 'admin_staff', 'teacher_student', 'general'];
    const finalConversationType = conversationType && validTypes.includes(conversationType) 
      ? conversationType 
      : 'general';
    
    // Convert emails to user IDs
    const participantIds = [];
    for (const email of participantEmails) {
      const users = await query('SELECT id FROM users WHERE email = ?', [email]);
      if (users.length > 0) {
        participantIds.push(users[0].id);
      } else {
        console.warn(`User with email ${email} not found`);
      }
    }
    
    if (participantIds.length === 0) {
      return res.status(400).json({ error: 'BadRequest', message: 'No valid recipients found' });
    }
    
    const threadId = require('crypto').randomUUID();
    
    // Create thread WITH conversation_type
    await query(
      'INSERT INTO message_threads (id, subject, conversation_type, created_by, created_at) VALUES (?, ?, ?, ?, NOW())',
      [threadId, subject, finalConversationType, createdBy]
    );
    
    // Add creator as participant
    const allParticipants = [...new Set([createdBy, ...participantIds])];
    
    // Add all participants
    for (const userId of allParticipants) {
      const participantId = require('crypto').randomUUID();
      await query(
        'INSERT INTO message_participants (id, thread_id, user_id) VALUES (?, ?, ?)',
        [participantId, threadId, userId]
      );
    }
    
    const created = await query('SELECT * FROM message_threads WHERE id = ?', [threadId]);
    res.status(201).json({ 
      threadId: created[0].id, 
      conversationType: finalConversationType,
      ...created[0] 
    });
  } catch (error) {
    console.error('Create thread with role error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to create thread with role' });
  }
}

module.exports = {
  getUserThreads,
  createThread,
  getThreadMessages,
  sendMessage,
  markMessageAsRead,
  markThreadAsRead,
  getThreadParticipants,
  // New role-based endpoints
  getConversationsByRole,
  getUsersByRole,
  createThreadWithRole
};

