const express = require('express');
const cors = require('cors');
const controller = require('./controller');

const app = express();
const PORT = process.env.PORT || 5017;

// Middleware
app.use(cors());
app.use(express.json());

// Logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health/students', (req, res) => {
  res.json({ status: 'OK', service: 'students', timestamp: new Date().toISOString() });
});

// Student routes
app.get('/api/students/:studentId/my-class', controller.getMyClass);
app.get('/api/students/:studentId/dashboard', controller.getDashboard);
app.get('/api/students/:studentId/schedule', controller.getSchedule);
app.get('/api/students/:studentId/grades/summary', controller.getGradesSummary);
app.get('/api/students/:studentId/absences/summary', controller.getAbsencesSummary);
app.get('/api/students/:studentId/profile', controller.getProfile);

// Phase 2: New academic endpoints
app.get('/api/students/:studentId/academic-profile', controller.getAcademicProfile);
app.get('/api/students/:studentId/current-semester', controller.getCurrentSemester);
app.get('/api/students/:studentId/pfe', controller.getPFEProject);
app.post('/api/students/:studentId/pfe/proposal', controller.submitPFEProposal);
app.get('/api/students/:studentId/grades/semester/:year/:semester', controller.getGradesBySemester);
app.get('/api/students/:studentId/grades/overview', controller.getGradesOverview);

// Specialty progression endpoints
app.post('/api/students/:id/assign-specialty', controller.assignSpecialty);
app.get('/api/students/:id/progression', controller.getStudentProgression);
app.get('/api/students/:id/progression/history', controller.getProgressionHistory);
app.get('/api/students/:id/progression/status', controller.checkProgressionStatus);
app.post('/api/students/bulk-assign-specialties', controller.bulkAssignSpecialties);

// New specialty table endpoints
app.get('/api/students/specialty/:specialtyCode', controller.getBySpecialty);
app.get('/api/students/:studentId/specialty-info', controller.getSpecialtyInfo);
app.post('/api/students/:studentId/move-to-specialty', controller.moveToSpecialty);

// Class system endpoints
app.get('/api/students/:studentId/subject-teachers', controller.getSubjectTeachers);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Route non trouvée',
    path: req.path,
    method: req.method
  });
});

// Error handler
app.use((err, req, res, next) => {
  console.error('Error:', err);
  res.status(500).json({ 
    error: 'Erreur interne du serveur',
    message: err.message 
  });
});

// Start server
app.listen(PORT, () => {
  console.log(`✅ Service Students running on port ${PORT}`);
  console.log(`📍 Health check: http://localhost:${PORT}/health/students`);
});

module.exports = app;
