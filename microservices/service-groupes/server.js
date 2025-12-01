require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { testConnection } = require('./db');
const controller = require('./controller');

const app = express();
const PORT = process.env.PORT || 5004;

// Middleware
app.use(cors());
app.use(express.json());

// Health check with database status
const { healthCheck } = require('./db');
app.get('/health', async (req, res) => {
  try {
    const dbHealth = await healthCheck();
    res.json({ 
      status: dbHealth.healthy ? 'OK' : 'DEGRADED', 
      service: 'Groupes Service',
      port: PORT,
      database: dbHealth.healthy ? 'connected' : 'disconnected',
      poolStats: dbHealth.stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      service: 'Groupes Service',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Routes - ORDER MATTERS! More specific routes MUST come before generic ones
// Student-related routes (most specific first)
app.get('/api/groupes/students/available', controller.getAvailableStudents);
app.get('/api/students/:studentId/group', controller.getStudentGroup);
app.get('/api/students/:studentId/class-info', controller.getStudentClassInfo);

// Program-specific routes
app.get('/api/groupes/program/:programId/levels', controller.getLevelsByProgram);

// Code generation route (specific)
app.post('/api/groupes/generate-code', controller.generateGroupCode);

// Group with student operations
app.get('/api/groupes/:groupId/students', controller.getGroupStudents);
app.post('/api/groupes/:groupId/students', controller.assignStudents);
app.delete('/api/groupes/:groupId/students/:studentId', controller.removeStudent);

// Generic group routes (must come LAST because :id catches everything)
app.get('/api/groupes', controller.getAllGroupes);
app.get('/api/groupes/:id', controller.getGroupById);
app.post('/api/groupes', controller.createGroup);
app.put('/api/groupes/:id', controller.updateGroup);
app.delete('/api/groupes/:id', controller.deleteGroup);

// Error handler
app.use((err, req, res, next) => {
  console.error('[Service Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error'
  });
});

// Start server
const startServer = async () => {
  const connected = await testConnection();
  if (!connected) {
    console.warn('⚠️  Warning: Database connection failed, but service will start anyway');
    console.warn('⚠️  Please check your DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, and DB_NAME in .env file');
  }

  app.listen(PORT, () => {
    console.log(`\n👥 Groupes Service running on port ${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    console.log(`   Endpoints: /api/groupes\n`);
  });
};

startServer();
