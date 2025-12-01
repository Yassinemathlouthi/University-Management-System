require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');

const app = express();
const PORT = process.env.PORT || 5018;

// Middleware
app.use(cors());
app.use(express.json());

// Health check
app.get('/health/pfe', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'service-pfe',
    timestamp: new Date().toISOString() 
  });
});

// Routes

// Get all PFE projects with filters (?status, ?specialtyId, ?studentId)
app.get('/api/pfe/projects', controller.getAllPFEProjects);

// Get single PFE project by ID
app.get('/api/pfe/projects/:id', controller.getPFEProject);

// Create/Submit PFE proposal
app.post('/api/pfe/proposals', controller.createPFEProposal);

// Update PFE project
app.put('/api/pfe/projects/:id', controller.updatePFEProject);

// Schedule defense
app.post('/api/pfe/projects/:id/defense', controller.scheduleDefense);

// Get jury for a PFE
app.get('/api/pfe/projects/:pfeId/jury', controller.getJury);

// Assign jury member
app.post('/api/pfe/projects/:pfeId/jury', controller.assignJuryMember);

// Remove jury member
app.delete('/api/pfe/projects/:pfeId/jury/:juryId', controller.removeJuryMember);

// Submit jury member grade
app.put('/api/pfe/projects/:pfeId/jury/:juryId/grade', controller.submitJuryGrade);

// Get available supervisors
app.get('/api/pfe/supervisors', controller.getAvailableSupervisors);

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({ 
    error: 'Erreur interne du serveur',
    message: err.message 
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ error: 'Route non trouvée' });
});

// Start server
app.listen(PORT, () => {
  console.log(`Service PFE running on port ${PORT}`);
  console.log(`Health check: http://localhost:${PORT}/health/pfe`);
});

module.exports = app;
