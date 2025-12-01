// Service Profil - Controller
const { query, withTransaction } = require('./db');
const crypto = require('crypto');

const parseRoles = (rolesHeader = '') =>
  rolesHeader
    .split(',')
    .map(role => role.trim())
    .filter(Boolean);

const profileSelect = `
  SELECT 
    u.id,
    u.email,
    u.first_name,
    u.last_name,
    u.avatar_url,
    u.is_active,
    u.last_login_at,
    u.created_at,
    GROUP_CONCAT(DISTINCT r.code) AS roles,
    GROUP_CONCAT(DISTINCT r.name) AS role_names,
    MAX(tp.phone) AS teacher_phone,
    MAX(tp.office_location) AS teacher_office_location,
    MAX(tp.office_hours) AS teacher_office_hours,
    MAX(tp.bio) AS teacher_bio,
    MAX(tp.expertise) AS teacher_expertise,
    MAX(tp.updated_at) AS teacher_profile_updated_at
  FROM users u
  LEFT JOIN user_roles ur ON ur.user_id = u.id
  LEFT JOIN roles r ON r.id = ur.role_id
  LEFT JOIN teacher_profiles tp ON tp.user_id = u.id
  WHERE u.id = ?
`;

const profileGroupBy = 'GROUP BY u.id';

const mapProfileRow = (row) => {
  if (!row) {
    return null;
  }

  const roles = row.roles ? row.roles.split(',').filter(Boolean) : [];
  const roleNames = row.role_names ? row.role_names.split(',').filter(Boolean) : [];

  const profile = {
    id: row.id,
    email: row.email,
    firstName: row.first_name,
    lastName: row.last_name,
    avatarUrl: row.avatar_url,
    isActive: row.is_active,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    roles,
    roleNames
  };

  const hasTeacherData = row.teacher_phone || row.teacher_office_location || row.teacher_office_hours || row.teacher_bio || row.teacher_expertise;
  if (roles.includes('teacher') || hasTeacherData) {
    profile.teacherProfile = {
      phone: row.teacher_phone || '',
      officeLocation: row.teacher_office_location || '',
      officeHours: row.teacher_office_hours || '',
      bio: row.teacher_bio || '',
      expertise: row.teacher_expertise || '',
      updatedAt: row.teacher_profile_updated_at || null
    };
  }

  return profile;
};

const fetchProfileById = async (userId) => {
  const rows = await query(`${profileSelect} ${profileGroupBy}`, [userId]);
  return mapProfileRow(rows[0]);
};

// Get my profile (current user)
async function getMyProfile(req, res) {
  try {
    // User ID should come from JWT middleware (from API Gateway)
    const userId = req.headers['x-user-id'];
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized', message: 'User ID not found' });
    }

    const profile = await fetchProfileById(userId);

    if (!profile) {
      return res.status(404).json({ error: 'NotFound', message: 'User not found' });
    }

    res.json(profile);
  } catch (error) {
    console.error('[Service Profil] Get my profile error:', error);
    const errorMessage = error.code === 'ECONNREFUSED' || error.code === 'PROTOCOL_CONNECTION_LOST' 
      ? 'Database connection error. Please check database configuration.'
      : 'Failed to fetch profile';
    res.status(500).json({ 
      error: 'InternalError', 
      message: errorMessage,
      service: 'profil',
      details: process.env.NODE_ENV === 'development' ? error.message : undefined
    });
  }
}

// Update my profile (current user)
async function updateMyProfile(req, res) {
  try {
    const userId = req.headers['x-user-id'];
    
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized', message: 'User ID not found' });
    }

    const { firstName, lastName, avatarUrl, teacherProfile = {} } = req.body || {};

    const sanitizedFirstName = firstName ? String(firstName).trim() : '';
    const sanitizedLastName = lastName ? String(lastName).trim() : '';

    if (!sanitizedFirstName || !sanitizedLastName) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'First name and last name are required' 
      });
    }

    const roles = parseRoles(req.headers['x-user-roles'] || '');
    const isTeacher = roles.includes('teacher');

    const normalizedTeacherProfile = {
      phone: teacherProfile.phone ? String(teacherProfile.phone).trim() : '',
      officeLocation: teacherProfile.officeLocation ? String(teacherProfile.officeLocation).trim() : '',
      officeHours: teacherProfile.officeHours ? String(teacherProfile.officeHours).trim() : '',
      bio: teacherProfile.bio ? String(teacherProfile.bio).trim() : '',
      expertise: teacherProfile.expertise ? String(teacherProfile.expertise).trim() : ''
    };

    if (normalizedTeacherProfile.phone && normalizedTeacherProfile.phone.length > 30) {
      return res.status(400).json({ error: 'BadRequest', message: 'Le numéro de téléphone est trop long (30 caractères max.)' });
    }

    if (normalizedTeacherProfile.officeLocation && normalizedTeacherProfile.officeLocation.length > 120) {
      return res.status(400).json({ error: 'BadRequest', message: 'Le bureau ne peut dépasser 120 caractères' });
    }

    if (normalizedTeacherProfile.officeHours && normalizedTeacherProfile.officeHours.length > 255) {
      return res.status(400).json({ error: 'BadRequest', message: 'Les horaires de permanence ne peuvent dépasser 255 caractères' });
    }

    const shouldUpsertTeacherProfile = isTeacher || Object.values(normalizedTeacherProfile).some(value => value);

    await withTransaction(async (connection) => {
      await connection.execute(
        'UPDATE users SET first_name = ?, last_name = ?, avatar_url = ?, updated_at = NOW() WHERE id = ?',
        [sanitizedFirstName, sanitizedLastName, avatarUrl ? String(avatarUrl).trim() : null, userId]
      );

      if (shouldUpsertTeacherProfile) {
        await connection.execute(
          `INSERT INTO teacher_profiles (id, user_id, phone, office_location, office_hours, bio, expertise, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             phone = VALUES(phone),
             office_location = VALUES(office_location),
             office_hours = VALUES(office_hours),
             bio = VALUES(bio),
             expertise = VALUES(expertise),
             updated_at = NOW()`,
          [
            crypto.randomUUID(),
            userId,
            normalizedTeacherProfile.phone || null,
            normalizedTeacherProfile.officeLocation || null,
            normalizedTeacherProfile.officeHours || null,
            normalizedTeacherProfile.bio || null,
            normalizedTeacherProfile.expertise || null
          ]
        );
      }
    });

    const updatedProfile = await fetchProfileById(userId);
    res.json(updatedProfile);
  } catch (error) {
    console.error('Update my profile error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update profile' });
  }
}

// Get user profile by ID (admin only)
async function getUserProfile(req, res) {
  try {
    const requestingUserId = req.headers['x-user-id'];
    const requestingUserRoles = req.headers['x-user-roles'] || '';
    const { userId } = req.params;

    // Check if user is admin or viewing own profile
    if (!requestingUserRoles.includes('admin') && requestingUserId !== userId) {
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: 'You can only view your own profile' 
      });
    }

    const profile = await fetchProfileById(userId);

    if (!profile) {
      return res.status(404).json({ error: 'NotFound', message: 'User not found' });
    }

    res.json(profile);
  } catch (error) {
    console.error('Get user profile error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to fetch profile' });
  }
}

// Update user profile by ID (admin only)
async function updateUserProfile(req, res) {
  try {
    const requestingUserRoles = req.headers['x-user-roles'] || '';
    const { userId } = req.params;

    // Check if user is admin
    if (!requestingUserRoles.includes('admin')) {
      return res.status(403).json({ 
        error: 'Forbidden', 
        message: 'Only admins can update other users profiles' 
      });
    }

    const { firstName, lastName, avatarUrl, isActive, teacherProfile = {} } = req.body || {};

    const sanitizedFirstName = firstName ? String(firstName).trim() : '';
    const sanitizedLastName = lastName ? String(lastName).trim() : '';

    if (!sanitizedFirstName || !sanitizedLastName) {
      return res.status(400).json({ 
        error: 'BadRequest', 
        message: 'First name and last name are required' 
      });
    }

    const normalizedTeacherProfile = {
      phone: teacherProfile.phone ? String(teacherProfile.phone).trim() : '',
      officeLocation: teacherProfile.officeLocation ? String(teacherProfile.officeLocation).trim() : '',
      officeHours: teacherProfile.officeHours ? String(teacherProfile.officeHours).trim() : '',
      bio: teacherProfile.bio ? String(teacherProfile.bio).trim() : '',
      expertise: teacherProfile.expertise ? String(teacherProfile.expertise).trim() : ''
    };

    if (normalizedTeacherProfile.phone && normalizedTeacherProfile.phone.length > 30) {
      return res.status(400).json({ error: 'BadRequest', message: 'Le numéro de téléphone est trop long (30 caractères max.)' });
    }

    if (normalizedTeacherProfile.officeLocation && normalizedTeacherProfile.officeLocation.length > 120) {
      return res.status(400).json({ error: 'BadRequest', message: 'Le bureau ne peut dépasser 120 caractères' });
    }

    if (normalizedTeacherProfile.officeHours && normalizedTeacherProfile.officeHours.length > 255) {
      return res.status(400).json({ error: 'BadRequest', message: 'Les horaires de permanence ne peuvent dépasser 255 caractères' });
    }

    const shouldUpsertTeacherProfile = Object.values(normalizedTeacherProfile).some(value => value);

    await withTransaction(async (connection) => {
      await connection.execute(
        'UPDATE users SET first_name = ?, last_name = ?, avatar_url = ?, is_active = ?, updated_at = NOW() WHERE id = ?',
        [
          sanitizedFirstName,
          sanitizedLastName,
          avatarUrl ? String(avatarUrl).trim() : null,
          isActive !== undefined ? (isActive ? 1 : 0) : 1,
          userId
        ]
      );

      if (shouldUpsertTeacherProfile) {
        await connection.execute(
          `INSERT INTO teacher_profiles (id, user_id, phone, office_location, office_hours, bio, expertise, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
           ON DUPLICATE KEY UPDATE
             phone = VALUES(phone),
             office_location = VALUES(office_location),
             office_hours = VALUES(office_hours),
             bio = VALUES(bio),
             expertise = VALUES(expertise),
             updated_at = NOW()`,
          [
            crypto.randomUUID(),
            userId,
            normalizedTeacherProfile.phone || null,
            normalizedTeacherProfile.officeLocation || null,
            normalizedTeacherProfile.officeHours || null,
            normalizedTeacherProfile.bio || null,
            normalizedTeacherProfile.expertise || null
          ]
        );
      }
    });

    const updatedProfile = await fetchProfileById(userId);
    res.json(updatedProfile);
  } catch (error) {
    console.error('Update user profile error:', error);
    res.status(500).json({ error: 'InternalError', message: 'Failed to update profile' });
  }
}

module.exports = {
  getMyProfile,
  updateMyProfile,
  getUserProfile,
  updateUserProfile
};

