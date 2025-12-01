require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { testConnection } = require('./db');
const controller = require('./controller');

const app = express();
const PORT = process.env.PORT || 5001;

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
      service: 'Départements Service',
      port: PORT,
      database: dbHealth.healthy ? 'connected' : 'disconnected',
      poolStats: dbHealth.stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      service: 'Départements Service',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Routes
app.get('/api/departements', controller.getAllDepartments);
app.get('/api/departements/:id', controller.getDepartmentById);
app.post('/api/departements', controller.createDepartment);
app.post('/api/departements/generate-code', controller.generateDepartmentCode);
app.put('/api/departements/:id', controller.updateDepartment);
app.delete('/api/departements/:id', controller.deleteDepartment);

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
    console.log(`\n🏢 Départements Service running on port ${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    console.log(`   Endpoints: /api/departements\n`);
  });
};

startServer();
