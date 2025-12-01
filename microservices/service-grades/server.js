// service-grades - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5010;

app.use(cors());
app.use(express.json());

app.get('/api/grades/student/:studentId', controller.getStudentGrades);
app.get('/api/grades/course/:courseId', controller.getCourseGrades);
app.get('/api/grades/enrollment/:enrollmentId', controller.getEnrollmentGrades);
app.post('/api/grades', controller.createGrade);
app.post('/api/grades/bulk', controller.createBulkGrades);
app.put('/api/grades/:id', controller.updateGrade);
app.delete('/api/grades/:id', controller.deleteGrade);

// New: Specialty request eligibility endpoints
app.get('/api/grades/students/:studentId/gpa', controller.getStudentGPA);
app.get('/api/grades/students/:studentId/key-subjects', controller.getKeySubjectsGrades);
app.post('/api/grades/students/:studentId/check-eligibility', controller.checkStudentEligibility);

app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'service-grades',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, async () => {
  console.log(`service-grades running on port ${PORT}`);
  await testConnection();
  console.log(`Ready!`);
});
