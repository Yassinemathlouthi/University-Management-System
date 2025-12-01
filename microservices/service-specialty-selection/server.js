const express = require('express');
const cors = require('cors');
const controller = require('./controller');

const app = express();
const PORT = process.env.PORT || 5020;

// Middleware
app.use(cors());
app.use(express.json());

// Logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// Health check
app.get('/health/specialty-selection', (req, res) => {
  res.json({ status: 'OK', service: 'specialty-selection', timestamp: new Date().toISOString() });
});

// Specialty selection routes
app.get('/api/specialty-selection/eligibility/:studentId', controller.checkEligibility);
app.get('/api/specialty-selection/programs/:departmentId', controller.getPrograms);
app.post('/api/specialty-selection/requests', controller.submitRequest);
app.get('/api/specialty-selection/requests', controller.getAllRequests);
app.get('/api/specialty-selection/requests/:requestId', controller.getRequestById);
app.post('/api/specialty-selection/requests/:requestId/approve-first', controller.approveFirstChoice);
app.post('/api/specialty-selection/requests/:requestId/approve-second', controller.approveSecondChoice);
app.post('/api/specialty-selection/requests/:requestId/reject-both', controller.rejectBoth);
app.get('/api/specialty-selection/periods', controller.getPeriods);
app.post('/api/specialty-selection/periods', controller.createPeriod);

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

app.listen(PORT, () => {
  console.log(`✅ Service Specialty Selection running on port ${PORT}`);
});
