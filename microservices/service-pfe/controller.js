const pool = require('./db');

// Get all PFE projects with filters
async function getAllPFEProjects(req, res) {
  try {
    const { status, specialtyId, year, studentId } = req.query;
    
    let query = `
      SELECT 
        pfe.id,
        pfe.student_id,
        pfe.title,
        pfe.description,
        pfe.status,
        pfe.company_name,
        pfe.company_supervisor,
        pfe.proposal_date,
        pfe.approval_date,
        pfe.submission_date,
        pfe.defense_date,
        pfe.defense_room,
        pfe.supervisor_grade,
        pfe.defense_grade,
        pfe.final_grade,
        pfe.created_at,
        s.code as specialty_code,
        s.name as specialty_name,
        CONCAT(student.first_name, ' ', student.last_name) as student_name,
        student.email as student_email,
        CONCAT(supervisor.first_name, ' ', supervisor.last_name) as supervisor_name,
        supervisor.email as supervisor_email
      FROM pfe_projects pfe
      INNER JOIN specialties s ON pfe.specialty_id = s.id COLLATE utf8mb4_general_ci
      INNER JOIN users student ON pfe.student_id = student.id COLLATE utf8mb4_general_ci
      LEFT JOIN users supervisor ON pfe.supervisor_id = supervisor.id COLLATE utf8mb4_general_ci
      WHERE 1=1
    `;
    
    const params = [];
    
    if (status) {
      query += ' AND pfe.status = ?';
      params.push(status);
    }
    
    if (specialtyId) {
      query += ' AND pfe.specialty_id = ?';
      params.push(specialtyId);
    }
    
    if (studentId) {
      query += ' AND pfe.student_id = ?';
      params.push(studentId);
    }
    
    query += ' ORDER BY pfe.defense_date DESC, pfe.created_at DESC';
    
    const [projects] = await pool.execute(query, params);
    
    res.json({
      total: projects.length,
      projects
    });
    
  } catch (error) {
    console.error('Error fetching PFE projects:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des projets PFE',
      message: error.message 
    });
  }
}

// Get single PFE project by ID
async function getPFEProject(req, res) {
  try {
    const { id } = req.params;
    
    const query = `
      SELECT 
        pfe.id,
        pfe.student_id,
        pfe.title,
        pfe.description,
        pfe.status,
        pfe.company_name,
        pfe.company_supervisor,
        pfe.proposal_date,
        pfe.approval_date,
        pfe.submission_date,
        pfe.defense_date,
        pfe.defense_room,
        pfe.supervisor_grade,
        pfe.defense_grade,
        pfe.final_grade,
        pfe.proposal_document_path,
        pfe.final_report_path,
        pfe.created_at,
        pfe.updated_at,
        s.code as specialty_code,
        s.name as specialty_name,
        CONCAT(student.first_name, ' ', student.last_name) as student_name,
        student.email as student_email,
        CONCAT(supervisor.first_name, ' ', supervisor.last_name) as supervisor_name,
        supervisor.email as supervisor_email
      FROM pfe_projects pfe
      INNER JOIN specialties s ON pfe.specialty_id = s.id COLLATE utf8mb4_general_ci
      INNER JOIN users student ON pfe.student_id = student.id COLLATE utf8mb4_general_ci
      LEFT JOIN users supervisor ON pfe.supervisor_id = supervisor.id COLLATE utf8mb4_general_ci
      WHERE pfe.id = ?
    `;
    
    const [projects] = await pool.execute(query, [id]);
    
    if (projects.length === 0) {
      return res.status(404).json({ error: 'Projet PFE non trouvé' });
    }
    
    // Get jury members
    const juryQuery = `
      SELECT 
        j.id,
        j.role,
        j.grade,
        j.comments,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        u.email as teacher_email
      FROM pfe_defense_jury j
      INNER JOIN users u ON j.teacher_id = u.id COLLATE utf8mb4_general_ci
      WHERE j.pfe_id = ?
      ORDER BY 
        CASE j.role 
          WHEN 'president' THEN 1 
          WHEN 'supervisor' THEN 2 
          WHEN 'examiner' THEN 3 
        END
    `;
    
    const [jury] = await pool.execute(juryQuery, [id]);
    
    res.json({
      project: projects[0],
      jury
    });
    
  } catch (error) {
    console.error('Error fetching PFE project:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération du projet PFE',
      message: error.message 
    });
  }
}

// Create/Submit PFE proposal
async function createPFEProposal(req, res) {
  try {
    const { studentId, title, description, companyName, companySupervisor, supervisorId, specialtyId } = req.body;
    
    if (!studentId || !title || !description) {
      return res.status(400).json({ 
        error: 'studentId, title et description sont requis' 
      });
    }
    
    // Check if student already has a PFE
    const [existing] = await pool.execute(
      'SELECT id FROM pfe_projects WHERE student_id = ?',
      [studentId]
    );
    
    if (existing.length > 0) {
      return res.status(400).json({ 
        error: 'Cet étudiant a déjà un projet PFE' 
      });
    }
    
    // Get student's specialty if not provided
    let actualSpecialtyId = specialtyId;
    if (!actualSpecialtyId) {
      const [studentInfo] = await pool.execute(
        'SELECT current_specialty_id FROM student_academic_info WHERE student_id = ?',
        [studentId]
      );
      
      if (studentInfo.length === 0) {
        return res.status(404).json({ error: 'Informations académiques de l\'étudiant non trouvées' });
      }
      
      actualSpecialtyId = studentInfo[0].current_specialty_id;
    }
    
    // Insert PFE project
    const insertQuery = `
      INSERT INTO pfe_projects 
        (id, student_id, specialty_id, title, description, company_name, company_supervisor, supervisor_id, status, proposal_date, created_at, updated_at)
      VALUES 
        (UUID(), ?, ?, ?, ?, ?, ?, ?, 'proposed', NOW(), NOW(), NOW())
    `;
    
    await pool.execute(insertQuery, [
      studentId,
      actualSpecialtyId,
      title,
      description,
      companyName || null,
      companySupervisor || null,
      supervisorId || null
    ]);
    
    // Update student's PFE status
    await pool.execute(
      'UPDATE student_academic_info SET pfe_status = ?, is_in_pfe_period = TRUE WHERE student_id = ?',
      ['proposed', studentId]
    );
    
    res.status(201).json({ 
      success: true,
      message: 'Proposition de PFE soumise avec succès',
      status: 'proposed'
    });
    
  } catch (error) {
    console.error('Error creating PFE proposal:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la création de la proposition PFE',
      message: error.message 
    });
  }
}

// Update PFE project
async function updatePFEProject(req, res) {
  try {
    const { id } = req.params;
    const updates = req.body;
    
    const allowedFields = [
      'title', 'description', 'status', 'company_name', 'company_supervisor',
      'supervisor_id', 'approval_date', 'submission_date', 'defense_date',
      'defense_room', 'supervisor_grade', 'defense_grade', 'final_grade',
      'proposal_document_path', 'final_report_path'
    ];
    
    const fields = [];
    const values = [];
    
    Object.keys(updates).forEach(key => {
      if (allowedFields.includes(key)) {
        fields.push(`${key} = ?`);
        values.push(updates[key]);
      }
    });
    
    if (fields.length === 0) {
      return res.status(400).json({ error: 'Aucun champ valide à mettre à jour' });
    }
    
    values.push(id);
    
    const query = `UPDATE pfe_projects SET ${fields.join(', ')}, updated_at = NOW() WHERE id = ?`;
    
    const [result] = await pool.execute(query, values);
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Projet PFE non trouvé' });
    }
    
    // If status changed to approved, update student status
    if (updates.status === 'approved') {
      const [project] = await pool.execute('SELECT student_id FROM pfe_projects WHERE id = ?', [id]);
      if (project.length > 0) {
        await pool.execute(
          'UPDATE student_academic_info SET pfe_status = ? WHERE student_id = ?',
          ['approved', project[0].student_id]
        );
        
        // Notify student about approval
        try {
          const [student] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [project[0].student_id]);
          if (student.length > 0) {
            await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
              userId: student[0].user_id,
              type: 'pfe_approved',
              title: 'PFE approuvé',
              body: '✅ Votre projet de fin d\'études a été approuvé. Vous pouvez maintenant commencer à travailler.',
              meta: JSON.stringify({ pfe_id: id, status: 'approved' })
            }, { timeout: 3000 });
            console.log(`[PFE] Notified student ${student[0].user_id} about PFE approval`);
          }
        } catch (notifError) {
          console.warn('[PFE] Failed to send approval notification:', notifError.message);
        }
      }
    }
    
    // If status changed to rejected, notify student
    if (updates.status === 'rejected') {
      const [project] = await pool.execute('SELECT student_id FROM pfe_projects WHERE id = ?', [id]);
      if (project.length > 0) {
        try {
          const [student] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [project[0].student_id]);
          if (student.length > 0) {
            await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
              userId: student[0].user_id,
              type: 'pfe_rejected',
              title: 'PFE refusé',
              body: '❌ Votre projet de fin d\'études a été refusé. Veuillez consulter les commentaires et soumettre une nouvelle proposition.',
              meta: JSON.stringify({ pfe_id: id, status: 'rejected' })
            }, { timeout: 3000 });
            console.log(`[PFE] Notified student ${student[0].user_id} about PFE rejection`);
          }
        } catch (notifError) {
          console.warn('[PFE] Failed to send rejection notification:', notifError.message);
        }
      }
    }
    
    res.json({ 
      success: true,
      message: 'Projet PFE mis à jour avec succès'
    });
    
  } catch (error) {
    console.error('Error updating PFE project:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la mise à jour du projet PFE',
      message: error.message 
    });
  }
}

// Schedule defense
async function scheduleDefense(req, res) {
  try {
    const { id } = req.params;
    const { defenseDate, defenseRoom } = req.body;
    
    if (!defenseDate) {
      return res.status(400).json({ error: 'Date de soutenance requise' });
    }
    
    const [result] = await pool.execute(
      'UPDATE pfe_projects SET defense_date = ?, defense_room = ?, status = ?, updated_at = NOW() WHERE id = ?',
      [defenseDate, defenseRoom || null, 'defense_scheduled', id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Projet PFE non trouvé' });
    }
    
    // Update student status
    const [project] = await pool.execute('SELECT student_id FROM pfe_projects WHERE id = ?', [id]);
    if (project.length > 0) {
      await pool.execute(
        'UPDATE student_academic_info SET pfe_status = ? WHERE student_id = ?',
        ['defense_scheduled', project[0].student_id]
      );
      
      // Notify student about defense scheduling
      try {
        const [student] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [project[0].student_id]);
        if (student.length > 0) {
          const defenseDateTime = new Date(defenseDate).toLocaleString('fr-FR');
          const roomText = defenseRoom ? ` en salle ${defenseRoom}` : '';
          
          await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
            userId: student[0].user_id,
            type: 'defense_scheduled',
            title: 'Soutenance PFE programmée',
            body: `📅 Votre soutenance est programmée le ${defenseDateTime}${roomText}`,
            meta: JSON.stringify({
              pfe_id: id,
              defense_date: defenseDate,
              defense_room: defenseRoom
            })
          }, { timeout: 3000 });
          console.log(`[PFE] Notified student ${student[0].user_id} about defense scheduling`);
        }
      } catch (notifError) {
        console.warn('[PFE] Failed to send defense scheduling notification:', notifError.message);
      }
    }
    
    res.json({ 
      success: true,
      message: 'Soutenance programmée avec succès'
    });
    
  } catch (error) {
    console.error('Error scheduling defense:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la programmation de la soutenance',
      message: error.message 
    });
  }
}

// Get jury for a PFE
async function getJury(req, res) {
  try {
    const { pfeId } = req.params;
    
    const query = `
      SELECT 
        j.id,
        j.pfe_id,
        j.teacher_id,
        j.role,
        j.grade,
        j.comments,
        CONCAT(u.first_name, ' ', u.last_name) as teacher_name,
        u.email as teacher_email
      FROM pfe_defense_jury j
      INNER JOIN users u ON j.teacher_id = u.id COLLATE utf8mb4_general_ci
      WHERE j.pfe_id = ?
      ORDER BY 
        CASE j.role 
          WHEN 'president' THEN 1 
          WHEN 'supervisor' THEN 2 
          WHEN 'examiner' THEN 3 
        END
    `;
    
    const [jury] = await pool.execute(query, [pfeId]);
    
    res.json({ jury });
    
  } catch (error) {
    console.error('Error fetching jury:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération du jury',
      message: error.message 
    });
  }
}

// Assign jury member
async function assignJuryMember(req, res) {
  try {
    const { pfeId } = req.params;
    const { teacherId, role } = req.body;
    
    if (!teacherId || !role) {
      return res.status(400).json({ error: 'teacherId et role sont requis' });
    }
    
    const validRoles = ['president', 'supervisor', 'examiner'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ error: 'Role invalide. Utilisez: president, supervisor, ou examiner' });
    }
    
    // Check if role already assigned
    const [existing] = await pool.execute(
      'SELECT id FROM pfe_defense_jury WHERE pfe_id = ? AND role = ?',
      [pfeId, role]
    );
    
    if (existing.length > 0) {
      return res.status(400).json({ error: `Un ${role} est déjà assigné à ce jury` });
    }
    
    const insertQuery = `
      INSERT INTO pfe_defense_jury (id, pfe_id, teacher_id, role)
      VALUES (UUID(), ?, ?, ?)
    `;
    
    await pool.execute(insertQuery, [pfeId, teacherId, role]);
    
    res.status(201).json({ 
      success: true,
      message: 'Membre du jury assigné avec succès'
    });
    
  } catch (error) {
    console.error('Error assigning jury member:', error);
    res.status(500).json({ 
      error: 'Erreur lors de l\'assignation du membre du jury',
      message: error.message 
    });
  }
}

// Remove jury member
async function removeJuryMember(req, res) {
  try {
    const { pfeId, juryId } = req.params;
    
    const [result] = await pool.execute(
      'DELETE FROM pfe_defense_jury WHERE id = ? AND pfe_id = ?',
      [juryId, pfeId]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Membre du jury non trouvé' });
    }
    
    res.json({ 
      success: true,
      message: 'Membre du jury retiré avec succès'
    });
    
  } catch (error) {
    console.error('Error removing jury member:', error);
    res.status(500).json({ 
      error: 'Erreur lors du retrait du membre du jury',
      message: error.message 
    });
  }
}

// Submit jury grade
async function submitJuryGrade(req, res) {
  try {
    const { pfeId, juryId } = req.params;
    const { grade, comments } = req.body;
    
    if (grade === undefined || grade === null) {
      return res.status(400).json({ error: 'Note requise' });
    }
    
    if (grade < 0 || grade > 20) {
      return res.status(400).json({ error: 'La note doit être entre 0 et 20' });
    }
    
    const [result] = await pool.execute(
      'UPDATE pfe_defense_jury SET grade = ?, comments = ? WHERE id = ? AND pfe_id = ?',
      [grade, comments || null, juryId, pfeId]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Membre du jury non trouvé' });
    }
    
    // Calculate final grade if all jury members have graded
    await calculateFinalGrade(pfeId);
    
    res.json({ 
      success: true,
      message: 'Note soumise avec succès'
    });
    
  } catch (error) {
    console.error('Error submitting jury grade:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la soumission de la note',
      message: error.message 
    });
  }
}

// Helper function to calculate final grade
async function calculateFinalGrade(pfeId) {
  try {
    // Get all jury grades
    const [jury] = await pool.execute(
      'SELECT role, grade FROM pfe_defense_jury WHERE pfe_id = ? AND grade IS NOT NULL',
      [pfeId]
    );
    
    if (jury.length === 0) return;
    
    // Calculate average of jury grades as defense grade
    const defenseGrade = jury.reduce((sum, j) => sum + parseFloat(j.grade), 0) / jury.length;
    
    // Get supervisor grade
    const [project] = await pool.execute(
      'SELECT supervisor_grade FROM pfe_projects WHERE id = ?',
      [pfeId]
    );
    
    if (project.length === 0) return;
    
    const supervisorGrade = project[0].supervisor_grade;
    
    // Calculate final grade: 40% supervisor + 60% defense
    let finalGrade = null;
    if (supervisorGrade !== null) {
      finalGrade = (parseFloat(supervisorGrade) * 0.4) + (defenseGrade * 0.6);
      finalGrade = Math.round(finalGrade * 100) / 100;
    }
    
    // Update project with defense and final grades
    await pool.execute(
      'UPDATE pfe_projects SET defense_grade = ?, final_grade = ?, status = ?, updated_at = NOW() WHERE id = ?',
      [Math.round(defenseGrade * 100) / 100, finalGrade, finalGrade ? 'completed' : 'defense_completed', pfeId]
    );
    
    // Update student status
    if (finalGrade) {
      const [proj] = await pool.execute('SELECT student_id FROM pfe_projects WHERE id = ?', [pfeId]);
      if (proj.length > 0) {
        await pool.execute(
          'UPDATE student_academic_info SET pfe_status = ? WHERE student_id = ?',
          ['completed', proj[0].student_id]
        );
        
        // Notify student about final grade
        try {
          const [student] = await pool.execute('SELECT user_id FROM students WHERE id = ?', [proj[0].student_id]);
          if (student.length > 0) {
            const passed = finalGrade >= 10;
            const emoji = passed ? '🎉' : '📊';
            
            await axios.post(`${NOTIFICATIONS_SERVICE_URL}/api/notifications`, {
              userId: student[0].user_id,
              type: 'pfe_grade_posted',
              title: 'Note PFE disponible',
              body: `${emoji} Votre note finale de PFE est: ${finalGrade}/20 (Encadrement: ${supervisorGrade}/20, Soutenance: ${Math.round(defenseGrade * 100) / 100}/20)`,
              meta: JSON.stringify({
                pfe_id: pfeId,
                supervisor_grade: supervisorGrade,
                defense_grade: defenseGrade,
                final_grade: finalGrade,
                passed
              })
            }, { timeout: 3000 });
            console.log(`[PFE] Notified student ${student[0].user_id} about final PFE grade`);
          }
        } catch (notifError) {
          console.warn('[PFE] Failed to send grade notification:', notifError.message);
        }
      }
    }
    
  } catch (error) {
    console.error('Error calculating final grade:', error);
  }
}

// Get available supervisors (teachers)
async function getAvailableSupervisors(req, res) {
  try {
    const query = `
      SELECT 
        u.id,
        CONCAT(u.first_name, ' ', u.last_name) as name,
        u.email,
        COUNT(pfe.id) as current_students
      FROM users u
      INNER JOIN user_roles ur ON u.id = ur.user_id
      INNER JOIN roles r ON ur.role_id = r.id
      LEFT JOIN pfe_projects pfe ON pfe.supervisor_id = u.id AND pfe.status IN ('approved', 'in_progress', 'defense_scheduled')
      WHERE r.code = 'teacher'
      GROUP BY u.id, u.first_name, u.last_name, u.email
      ORDER BY current_students ASC, u.last_name ASC
    `;
    
    const [supervisors] = await pool.execute(query);
    
    res.json({ supervisors });
    
  } catch (error) {
    console.error('Error fetching supervisors:', error);
    res.status(500).json({ 
      error: 'Erreur lors de la récupération des encadrants',
      message: error.message 
    });
  }
}

module.exports = {
  getAllPFEProjects,
  getPFEProject,
  createPFEProposal,
  updatePFEProject,
  scheduleDefense,
  getJury,
  assignJuryMember,
  removeJuryMember,
  submitJuryGrade,
  getAvailableSupervisors
};
