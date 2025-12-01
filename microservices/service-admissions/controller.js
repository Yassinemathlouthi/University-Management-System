// Service Admissions - Controller
const { query } = require('./db');
const crypto = require('crypto');
const { createHttpError } = require('../lib/controller-helpers');

// ==================== STUDENT ENDPOINTS ====================

// Check eligibility for master program
async function checkEligibility(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    const { departmentId } = req.params;
    
    // Get student ID from user ID
    const studentResult = await query(
      'SELECT id FROM students WHERE user_id = ?',
      [userId]
    );
    
    if (studentResult.length === 0) {
      return res.status(404).json({ 
        eligible: false,
        message: 'Profil étudiant non trouvé' 
      });
    }
    
    const studentId = studentResult[0].id;
    
    // Get admission rules for department
    const rules = await query(
      'SELECT min_gpa, prerequisites FROM master_rules WHERE department_id = ?',
      [departmentId]
    );
    
    if (rules.length === 0) {
      return res.json({ 
        eligible: true,
        message: 'Aucune règle définie. Vous pouvez postuler.' 
      });
    }
    
    const { min_gpa, prerequisites } = rules[0];
    
    // Get student's current GPA from student_academic_info
    const gpaResult = await query(
      'SELECT cumulative_gpa FROM student_academic_info WHERE student_id = ?',
      [studentId]
    );
    
    const currentGpa = gpaResult[0]?.cumulative_gpa || 0;
    
    // Check GPA requirement
    if (currentGpa < min_gpa) {
      return res.json({ 
        eligible: false,
        message: `GPA insuffisant. Requis: ${min_gpa}/20, Actuel: ${currentGpa.toFixed(2)}/20`,
        currentGpa,
        requiredGpa: min_gpa
      });
    }
    
    // Check if already applied this year
    const currentYear = new Date().getFullYear();
    const existingApp = await query(
      'SELECT id, status FROM master_applications WHERE student_id = ? AND department_id = ? AND year = ?',
      [studentId, departmentId, currentYear]
    );
    
    if (existingApp.length > 0) {
      return res.json({ 
        eligible: false,
        message: `Vous avez déjà postulé cette année (Statut: ${existingApp[0].status})`,
        existingApplication: existingApp[0]
      });
    }
    
    res.json({ 
      eligible: true,
      message: 'Vous êtes éligible pour postuler!',
      currentGpa,
      requiredGpa: min_gpa
    });
  } catch (error) {
    console.error('[admissions] Eligibility check error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors de la vérification d\'éligibilité' });
    }
  }
}

// Submit master application
async function submitApplication(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    const { departmentId, year, gpa, motivation, dossierUrl } = req.body;
    
    if (!departmentId || !year || !gpa || !motivation) {
      return res.status(400).json({ 
        message: 'Département, année, GPA et motivation sont requis' 
      });
    }
    
    // Get student ID from user ID
    const studentResult = await query(
      'SELECT id FROM students WHERE user_id = ?',
      [userId]
    );
    
    if (studentResult.length === 0) {
      return res.status(404).json({ message: 'Profil étudiant non trouvé' });
    }
    
    const studentId = studentResult[0].id;
    
    // Check if already applied
    const existingApp = await query(
      'SELECT id FROM master_applications WHERE student_id = ? AND department_id = ? AND year = ?',
      [studentId, departmentId, year]
    );
    
    if (existingApp.length > 0) {
      return res.status(409).json({ 
        message: 'Vous avez déjà postulé à ce département cette année' 
      });
    }
    
    // Create application
    const id = crypto.randomUUID();
    const currentRound = 1; // Default to round 1
    
    await query(
      `INSERT INTO master_applications 
       (id, student_id, department_id, year, round, gpa, motivation, dossier_url, status, created_at) 
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'submitted', NOW())`,
      [id, studentId, departmentId, year, currentRound, gpa, motivation, dossierUrl || null]
    );
    
    const created = await query(`
      SELECT ma.*, d.name as department_name, d.code as department_code
      FROM master_applications ma
      JOIN departments d ON ma.department_id = d.id
      WHERE ma.id = ?
    `, [id]);
    
    res.status(201).json(created[0]);
  } catch (error) {
    console.error('[admissions] Submit application error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors de la soumission' });
    }
  }
}

// Get my applications (student)
async function getMyApplications(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    // Get student ID from user ID
    const studentResult = await query(
      'SELECT id FROM students WHERE user_id = ?',
      [userId]
    );
    
    if (studentResult.length === 0) {
      return res.json([]); // Return empty array if no student profile
    }
    
    const studentId = studentResult[0].id;
    
    const applications = await query(`
      SELECT ma.*, d.name as department_name, d.code as department_code,
             CONCAT(u.first_name, ' ', u.last_name) as decided_by_name
      FROM master_applications ma
      JOIN departments d ON ma.department_id = d.id
      LEFT JOIN users u ON ma.decided_by = u.id
      WHERE ma.student_id = ?
      ORDER BY ma.created_at DESC
    `, [studentId]);
    
    res.json(applications);
  } catch (error) {
    console.error('[admissions] Get my applications error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors du chargement des candidatures' });
    }
  }
}

// ==================== DIRECTOR/ADMIN ENDPOINTS ====================

// Get applications for department
async function getDepartmentApplications(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    const { departmentId } = req.params;
    const { status, round, year } = req.query;
    
    let sql = `
      SELECT ma.*, 
             CONCAT(u.first_name, ' ', u.last_name) as student_name,
             u.email as student_email,
             d.name as department_name,
             d.code as department_code,
             CONCAT(decider.first_name, ' ', decider.last_name) as decided_by_name
      FROM master_applications ma
      JOIN students s ON ma.student_id = s.id
      JOIN users u ON s.user_id = u.id
      JOIN departments d ON ma.department_id = d.id
      LEFT JOIN users decider ON ma.decided_by = decider.id
      WHERE ma.department_id = ?
    `;
    const params = [departmentId];
    
    if (status) {
      sql += ' AND ma.status = ?';
      params.push(status);
    }
    
    if (round) {
      sql += ' AND ma.round = ?';
      params.push(round);
    }
    
    if (year) {
      sql += ' AND ma.year = ?';
      params.push(year);
    }
    
    sql += ' ORDER BY ma.created_at DESC';
    
    const applications = await query(sql, params);
    res.json(applications);
  } catch (error) {
    console.error('[admissions] Get department applications error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors du chargement des candidatures' });
    }
  }
}

// Review application (accept/deny/waitlist)
async function reviewApplication(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    const { applicationId } = req.params;
    const { decision, comment } = req.body;
    
    if (!decision || !['accepted', 'denied', 'waitlisted'].includes(decision)) {
      return res.status(400).json({ 
        message: 'Decision doit être: accepted, denied, ou waitlisted' 
      });
    }
    
    // Get application details
    const app = await query(
      'SELECT * FROM master_applications WHERE id = ?',
      [applicationId]
    );
    
    if (app.length === 0) {
      return res.status(404).json({ message: 'Candidature non trouvée' });
    }
    
    const { department_id, year, student_id } = app[0];
    
    // If accepting, check quota
    if (decision === 'accepted') {
      const quotaResult = await query(
        'SELECT total, reserved FROM master_quotas WHERE department_id = ? AND year = ?',
        [department_id, year]
      );
      
      if (quotaResult.length > 0) {
        const { total, reserved } = quotaResult[0];
        
        if (reserved >= total) {
          return res.status(409).json({ 
            message: 'Quota épuisé. Augmentez le quota ou mettez en liste d\'attente.' 
          });
        }
        
        // Update application and increment quota
        await query('START TRANSACTION');
        
        await query(
          `UPDATE master_applications 
           SET status = ?, decided_by = ?, decided_at = NOW(), decision_comment = ?
           WHERE id = ?`,
          [decision, userId, comment || null, applicationId]
        );
        
        await query(
          'UPDATE master_quotas SET reserved = reserved + 1 WHERE department_id = ? AND year = ?',
          [department_id, year]
        );
        
        await query('COMMIT');
      } else {
        // No quota defined, just update application
        await query(
          `UPDATE master_applications 
           SET status = ?, decided_by = ?, decided_at = NOW(), decision_comment = ?
           WHERE id = ?`,
          [decision, userId, comment || null, applicationId]
        );
      }
    } else {
      // Deny or waitlist - just update application
      await query(
        `UPDATE master_applications 
         SET status = ?, decided_by = ?, decided_at = NOW(), decision_comment = ?
         WHERE id = ?`,
        [decision, userId, comment || null, applicationId]
      );
    }
    
    // Send notification
    try {
      const http = require('http');
      const titles = {
        accepted: 'Admission Master Acceptée',
        denied: 'Admission Master Refusée',
        waitlisted: 'Admission Master - Liste d\'Attente'
      };
      
      const bodies = {
        accepted: `Félicitations! Votre candidature pour le Master a été acceptée.${comment ? ' Commentaire: ' + comment : ''}`,
        denied: `Votre candidature pour le Master a été refusée.${comment ? ' Raison: ' + comment : ''}`,
        waitlisted: `Votre candidature est en liste d'attente.${comment ? ' Info: ' + comment : ''}`
      };
      
      // Get user_id from student_id
      const userResult = await query('SELECT user_id FROM students WHERE id = ?', [student_id]);
      
      if (userResult.length > 0) {
        const notifUserId = userResult[0].user_id;
        const data = JSON.stringify({
          userId: notifUserId,
          type: 'admission_decision',
          title: titles[decision],
          body: bodies[decision]
        });
        
        const req = http.request({
          hostname: 'localhost',
          port: 5013,
          path: '/api/notifications',
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }
        }, () => {});
        req.write(data);
        req.end();
      }
    } catch (err) {
      console.error('[admissions] Notification error:', err);
    }
    
    const updated = await query(`
      SELECT ma.*, d.name as department_name, d.code as department_code
      FROM master_applications ma
      JOIN departments d ON ma.department_id = d.id
      WHERE ma.id = ?
    `, [applicationId]);
    
    res.json(updated[0]);
  } catch (error) {
    await query('ROLLBACK').catch(() => {});
    console.error('[admissions] Review application error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors de l\'évaluation' });
    }
  }
}

// ==================== QUOTAS & RULES ====================

// Get all admission rules
async function getAllRules(req, res) {
  try {
    const rules = await query(`
      SELECT 
        mr.id,
        mr.department_id,
        mr.min_gpa,
        mr.prerequisites,
        mr.created_at,
        mr.updated_at,
        d.name as department_name,
        d.code as department_code
      FROM master_rules mr
      LEFT JOIN departments d ON d.id = mr.department_id
      ORDER BY d.name
    `);
    
    res.json(rules.map(rule => ({
      ...rule,
      prerequisites: rule.prerequisites ? JSON.parse(rule.prerequisites) : []
    })));
  } catch (error) {
    console.error('[admissions] Get all rules error:', error);
    res.status(500).json({ message: 'Erreur lors du chargement des règles' });
  }
}

// Update admission rules
async function updateRules(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    const { ruleId } = req.params;
    const { minGpa, prerequisites } = req.body;
    
    if (minGpa === undefined) {
      return res.status(400).json({ message: 'minGpa est requis' });
    }
    
    await query(
      'UPDATE master_rules SET min_gpa = ?, prerequisites = ?, updated_at = NOW() WHERE id = ?',
      [minGpa, JSON.stringify(prerequisites || []), ruleId]
    );
    
    const updated = await query(`
      SELECT mr.*, d.name as department_name, d.code as department_code
      FROM master_rules mr
      LEFT JOIN departments d ON d.id = mr.department_id
      WHERE mr.id = ?
    `, [ruleId]);
    
    if (updated.length === 0) {
      return res.status(404).json({ message: 'Règle non trouvée' });
    }
    
    res.json({
      ...updated[0],
      prerequisites: updated[0].prerequisites ? JSON.parse(updated[0].prerequisites) : []
    });
  } catch (error) {
    console.error('[admissions] Update rules error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors de la mise à jour des règles' });
    }
  }
}

// Get all quotas
async function getAllQuotas(req, res) {
  try {
    const quotas = await query(`
      SELECT 
        mq.id,
        mq.department_id,
        mq.year,
        mq.total,
        mq.reserved,
        mq.created_at,
        mq.updated_at,
        d.name as department_name,
        d.code as department_code
      FROM master_quotas mq
      LEFT JOIN departments d ON d.id = mq.department_id
      ORDER BY mq.year DESC, d.name
    `);
    
    res.json(quotas);
  } catch (error) {
    console.error('[admissions] Get all quotas error:', error);
    res.status(500).json({ message: 'Erreur lors du chargement des quotas' });
  }
}

// Update quota
async function updateQuota(req, res) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw createHttpError(401, 'Utilisateur non authentifié');
    }
    
    const { quotaId } = req.params;
    const { total, reserved } = req.body;
    
    if (total === undefined) {
      return res.status(400).json({ message: 'total est requis' });
    }
    
    // Check if total >= reserved
    const existing = await query('SELECT reserved FROM master_quotas WHERE id = ?', [quotaId]);
    
    if (existing.length === 0) {
      return res.status(404).json({ message: 'Quota non trouvé' });
    }
    
    const currentReserved = reserved !== undefined ? reserved : existing[0].reserved;
    
    if (total < currentReserved) {
      return res.status(400).json({ 
        message: `Le total ne peut pas être inférieur au nombre réservé (${currentReserved})` 
      });
    }
    
    if (reserved !== undefined) {
      await query(
        'UPDATE master_quotas SET total = ?, reserved = ?, updated_at = NOW() WHERE id = ?',
        [total, reserved, quotaId]
      );
    } else {
      await query(
        'UPDATE master_quotas SET total = ?, updated_at = NOW() WHERE id = ?',
        [total, quotaId]
      );
    }
    
    const updated = await query(`
      SELECT mq.*, d.name as department_name, d.code as department_code
      FROM master_quotas mq
      LEFT JOIN departments d ON d.id = mq.department_id
      WHERE mq.id = ?
    `, [quotaId]);
    
    res.json(updated[0]);
  } catch (error) {
    console.error('[admissions] Update quota error:', error);
    if (error.status) {
      res.status(error.status).json({ message: error.message });
    } else {
      res.status(500).json({ message: 'Erreur lors de la mise à jour du quota' });
    }
  }
}

module.exports = {
  checkEligibility,
  submitApplication,
  getMyApplications,
  getDepartmentApplications,
  reviewApplication,
  getAllRules,
  updateRules,
  getAllQuotas,
  updateQuota
};

