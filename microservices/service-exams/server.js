require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection, healthCheck } = require('./db');

const app = express();
const PORT = process.env.PORT || 5021;

app.use(cors());
app.use(express.json());

// Health check
app.get('/health', async (req, res) => {
  try {
    const dbHealth = await healthCheck();
    res.json({
      status: dbHealth.healthy ? 'OK' : 'DEGRADED',
      service: 'Exams Service',
      port: PORT,
      database: dbHealth.healthy ? 'connected' : 'disconnected',
      poolStats: dbHealth.stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      service: 'Exams Service',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Exam routes
app.post('/api/exams', controller.createExam);
app.get('/api/exams/teacher/:teacherId', controller.getTeacherExams);
app.get('/api/exams/student/:studentId', controller.getStudentExams);
app.get('/api/exams/upcoming/:studentId', controller.getUpcomingExams);
app.put('/api/exams/:id', controller.updateExam);
app.delete('/api/exams/:id', controller.deleteExam);
app.get('/api/exams/conflicts', controller.checkConflicts);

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
  }

  app.listen(PORT, () => {
    console.log(`\n📝 Exams Service running on port ${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    console.log(`   Endpoints: /api/exams\n`);
  });
};

startServer();
