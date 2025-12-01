// Service Courses - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5008;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/api/courses', controller.getAllCourses);
app.get('/api/courses/:id', controller.getCourseById);
app.get('/api/courses/teacher/:teacherId', controller.getTeacherCourses);
app.get('/api/teachers/user/:userId', controller.getTeacherByUserId);
app.get('/api/courses/student/:studentId', controller.getStudentCourses);
app.get('/api/courses/:courseId/students', controller.getCourseStudents);
app.get('/api/courses/:courseId/sections', controller.getCourseSections);
app.post('/api/courses', controller.createCourse);
app.put('/api/courses/:id', controller.updateCourse);
app.delete('/api/courses/:id', controller.deleteCourse);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'Service Courses',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n🚀 Service Courses running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready to manage courses!\n`);
});

