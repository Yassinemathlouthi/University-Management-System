// API Gateway - Authentication Controller (MySQL)
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query, queryOne } = require('./db');

const JWT_SECRET = process.env.JWT_SECRET || '54c36e0d05d9ac11450c64fb14bc048f136fb5dfec8c3192e6e2c39528e2b6071ca849c97bcc0ab5cad3956230cb67f52f510cc051a2fce35b0df6bcf53309d511ee993ec7e786b2c6f217e5d297781a3bba4043d0a790363b0759c6d3de3c6bce83d541a317fcb47a78b3b79e351ccf08b059348224f8b46f114c7f9fba5833fd72ec619390fe4ce5e9b8437785558de742703835e8fe8ff60674f773489bd394546015ccfe242f6fc05c4c0fbdebee79effb5c5cffa0876c004b124c4adc54aa6167bc43e9fcc533a4abe526a16435e3ef9fa8421968cfc78c5e2833724d0fc648ff4683ac2ede63a8d8943b8037c5942661342c2ed111824012ede6dd234e';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '24h';

// Register new user
async function register(req, res) {
  try {
    const { email, password, firstName, lastName, role } = req.body;

    // Validate input
    if (!email || !password || !firstName || !lastName) {
      return res.status(400).json({ error: 'BadRequest', message: 'All fields are required' });
    }

    // Validate password strength
    if (password.length < 8) {
      return res.status(400).json({ error: 'BadRequest', message: 'Password must be at least 8 characters' });
    }

    // Check if user already exists
    const existingUser = await queryOne('SELECT id FROM users WHERE email = ?', [email]);
    if (existingUser) {
      return res.status(409).json({ error: 'Conflict', message: 'Email already registered' });
    }

    // Hash password
    const passwordHash = await bcrypt.hash(password, 10);

    // Generate UUID for new user
    const userId = crypto.randomUUID();

    // Insert user
    await query(
      `INSERT INTO users (id, email, password_hash, first_name, last_name, is_active, created_at, updated_at) 
       VALUES (?, ?, ?, ?, ?, 1, NOW(), NOW())`,
      [userId, email, passwordHash, firstName, lastName]
    );

    // Get role ID (default to 'student' if not specified)
    const roleCode = role || 'student';
    const roleRow = await queryOne('SELECT id FROM roles WHERE name = ?', [roleCode]);
    
    if (!roleRow) {
      return res.status(400).json({ error: 'BadRequest', message: 'Invalid role' });
    }

    // Assign role to user
    await query(
      'INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)',
      [userId, roleRow.id]
    );

    // Return success (without sensitive data)
    res.status(201).json({
      user: {
        id: userId,
        email,
        firstName,
        lastName,
        role: roleCode
      }
    });

  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Registration failed' });
  }
}

// Login user
async function login(req, res) {
  try {
    const { email, password } = req.body;

    // Validate input
    if (!email || !password) {
      return res.status(400).json({ error: 'BadRequest', message: 'Email and password are required' });
    }

    // Get user
    const user = await queryOne(
      'SELECT id, email, password_hash, first_name, last_name, is_active FROM users WHERE email = ?',
      [email]
    );

    if (!user) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid credentials' });
    }

    // Check if account is active
    if (!user.is_active) {
      return res.status(423).json({ error: 'Locked', message: 'Account is disabled' });
    }

    // Verify password
    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ error: 'Unauthorized', message: 'Invalid credentials' });
    }

    // Get user roles
    const roles = await query(
      `SELECT r.name as code, r.name FROM roles r 
       JOIN user_roles ur ON ur.role_id = r.id 
       WHERE ur.user_id = ?`,
      [user.id]
    );

    // Update last login
    await query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

    // Generate JWT token
    const token = jwt.sign(
      {
        userId: user.id,
        email: user.email,
        roles: roles.map(r => r.code)
      },
      JWT_SECRET,
      { expiresIn: JWT_EXPIRES_IN }
    );

    // Calculate expiration time
    const expiresIn = 24 * 60 * 60; // 24 hours in seconds

    res.json({
      token: token, // Frontend expects 'token'
      accessToken: token, // Also provide accessToken for compatibility
      expiresIn,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        roles: roles.map(r => r.code)
      }
    });

  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Login failed' });
  }
}

// Get current user profile
async function me(req, res) {
  try {
    // User ID comes from auth middleware
    if (!req.user || !req.user.userId) {
      return res.status(401).json({ 
        error: 'Unauthorized', 
        message: 'User not authenticated' 
      });
    }
    
    const userId = req.user.userId;

    // Get user data
    const user = await queryOne(
      `SELECT id, email, first_name, last_name, avatar_url, is_active, last_login_at, created_at 
       FROM users WHERE id = ?`,
      [userId]
    );

    if (!user) {
      return res.status(404).json({ error: 'NotFound', message: 'User not found' });
    }

    // Get user roles
    const roles = await query(
      `SELECT r.name as code, r.name FROM roles r 
       JOIN user_roles ur ON ur.role_id = r.id 
       WHERE ur.user_id = ?`,
      [userId]
    );

    // Check if user is a student
    const student = await queryOne(
      'SELECT enrollment_no FROM students WHERE user_id = ?',
      [userId]
    );

    res.json({
      id: user.id,
      email: user.email,
      firstName: user.first_name,
      lastName: user.last_name,
      avatarUrl: user.avatar_url,
      isActive: user.is_active,
      lastLoginAt: user.last_login_at,
      createdAt: user.created_at,
      roles: roles.map(r => ({ code: r.code, name: r.name })),
      studentId: student ? student.enrollment_no : null
    });

  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to get profile' });
  }
}

// Logout (client-side token removal, but we can log it)
async function logout(req, res) {
  try {
    // In a real app, you might invalidate the token in a blacklist
    // For now, just return success
    res.status(204).send();
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Logout failed' });
  }
}

module.exports = {
  register,
  login,
  me,
  logout
};
