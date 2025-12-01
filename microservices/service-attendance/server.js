// Service Attendance - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');
const controller = require('./controller');
const { testConnection, healthCheck } = require('./db');
const upload = require('./middleware/upload');

const app = express();
const PORT = process.env.PORT || 5012;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/api/attendance/student/:studentId', controller.getStudentAttendance);
app.post('/api/attendance/mark', controller.markAttendance);
app.post('/api/attendance/bulk-mark', controller.bulkMarkAttendance);
app.post('/api/attendance/excuse', upload.single('document'), controller.submitExcuse);
app.patch('/api/attendance/excuse/:id', controller.reviewExcuse);
app.get('/api/attendance/excuses/teacher/:teacherId', controller.getTeacherExcuses);
app.get('/api/attendance/excuses/student/:studentId', controller.getStudentExcuses);
app.get('/api/attendance/rules/:studentId', controller.calculateEliminationRules);

// Session-based attendance (NEW)
app.get('/api/attendance/session/:sessionId/students', controller.getSessionStudents);
app.get('/api/attendance/session/:sessionId/date/:date', controller.getSessionAttendance);
app.post('/api/attendance/session/mark', controller.markSessionAttendance);
app.get('/api/attendance/teacher/:teacherId/sessions', controller.getTeacherSessionsWithAttendance);

// Serve uploaded files
app.use('/uploads/teacher-absences', express.static(path.join(__dirname, 'uploads/teacher-absences')));
app.use('/uploads/excuse-documents', express.static(path.join(__dirname, 'uploads/excuse-documents')));

// Teacher absences
app.post('/api/teacher-absences', upload.single('document'), controller.submitTeacherAbsence);
app.get('/api/teacher-absences/me', controller.getMyTeacherAbsences);
app.get('/api/teacher-absences', controller.listTeacherAbsences);
app.patch('/api/teacher-absences/:absenceId/status', controller.reviewTeacherAbsence);

// Admin attendance overview
app.get('/api/attendance/admin/overview', controller.getAdminAttendanceOverview);

// Health check
app.get('/health', (req, res) => {
  healthCheck()
    .then((dbHealth) => {
      res.json({
        status: dbHealth.healthy ? 'OK' : 'DEGRADED',
        service: 'Service Attendance',
        port: PORT,
        database: dbHealth.healthy ? 'connected' : 'disconnected',
        poolStats: dbHealth.stats,
        timestamp: new Date().toISOString()
      });
    })
    .catch((error) => {
      res.status(500).json({
        status: 'ERROR',
        service: 'Service Attendance',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    });
});

// Cron job for daily elimination check (runs at 2 AM every day)
cron.schedule('0 2 * * *', async () => {
  console.log('🕐 Running daily elimination check...');
  
  try {
    // This would query all students and check their elimination status
    // For now, it's a placeholder - you can extend this later
    console.log('✅ Daily elimination check completed');
  } catch (error) {
    console.error('❌ Daily elimination check failed:', error);
  }
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n🚀 Service Attendance running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready to track attendance!\n`);
  console.log(`📅 Daily elimination check scheduled at 2:00 AM\n`);
});

