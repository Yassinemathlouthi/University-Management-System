// service-schedules - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5011;

app.use(cors());
app.use(express.json());

// Original schedule routes
app.get('/api/schedules/student/:studentId', controller.getStudentSchedule);
app.get('/api/schedules/student/my-schedule', controller.getStudentSchedule); // Alternative route
app.get('/api/schedules/teacher/:teacherId', controller.getTeacherSchedule);
app.get('/api/schedules/today/:userId', controller.getTodaySchedule);
app.get('/api/exams/student/:studentId', controller.getStudentExams);
app.get('/api/tasks/assigned/:userId', controller.getUserTasks);
app.get('/api/activity-log', controller.getRecentActivities);

// Exam management routes
app.post('/api/exams', controller.createExam);
app.put('/api/exams/:id', controller.updateExam);
app.delete('/api/exams/:id', controller.deleteExam);
app.get('/api/exams/course/:courseId', controller.getCourseExams);
app.get('/api/exams/upcoming', controller.getUpcomingExams);

// Schedule proposals (teacher/director)
app.post('/api/schedules/proposals', controller.createProposal);
app.get('/api/schedules/proposals/:departmentId', controller.getDepartmentProposals);
app.patch('/api/schedules/proposals/:id/approve', controller.approveProposal);
app.patch('/api/schedules/proposals/:id/reject', controller.rejectProposal);

// Schedule CRUD with conflict detection (director)
app.post('/api/schedules', controller.createSchedule);
app.get('/api/schedules/conflicts', controller.getConflicts);

// =============================================================
// NEW: Admin Schedule Management Endpoints
// =============================================================

// Schedule session management
app.get('/api/schedules/admin/sessions', controller.getAdminSessions);
app.post('/api/schedules/admin/sessions', controller.createScheduleSession);
app.put('/api/schedules/admin/sessions/:id', controller.updateScheduleSession);
app.delete('/api/schedules/admin/sessions/:id', controller.deleteScheduleSession);

// Time slots and availability checking
app.get('/api/schedules/admin/time-slots', controller.getTimeSlots);
app.get('/api/schedules/admin/available-slots', controller.getAvailableSlots);

// NEW: Availability filtering endpoints
app.get('/api/schedules/admin/available-teachers', controller.getAvailableTeachers);
app.get('/api/schedules/admin/available-rooms', controller.getAvailableRooms);
app.get('/api/schedules/admin/subjects', controller.getSubjects);
app.get('/api/schedules/admin/teachers', controller.getAllTeachers);

// NEW: Smart filtering endpoints for session creation
app.get('/api/schedules/admin/groups/:groupId/subjects', controller.getGroupSubjects);
app.get('/api/schedules/admin/subjects/:subjectId/teachers', controller.getSubjectTeachers);
app.get('/api/schedules/admin/suitable-rooms', controller.getSuitableRooms);

// NEW: Conflict validation endpoint
app.post('/api/schedules/admin/validate', controller.validateSession);

// NEW: Auto-scheduler and template management
app.post('/api/schedules/admin/generate', controller.generateAutoSchedule);
app.get('/api/schedules/admin/templates', controller.listScheduleTemplates);
app.get('/api/schedules/admin/templates/:id', controller.getScheduleTemplate);
app.put('/api/schedules/admin/templates/:id', controller.updateScheduleTemplate);
app.delete('/api/schedules/admin/templates/:id', controller.deleteScheduleTemplate);
app.post('/api/schedules/admin/templates/:id/activate', controller.activateScheduleTemplate);

// Equipment management
app.get('/api/schedules/admin/equipment-types', controller.getEquipmentTypes);
app.get('/api/equipment-types', controller.getEquipmentTypes); // Direct access for frontend
app.get('/api/schedules/admin/rooms/:roomId/equipment', controller.getRoomEquipment);
app.post('/api/schedules/admin/rooms/:roomId/equipment', controller.assignEquipmentToRoom);
app.put('/api/schedules/admin/room-equipment/:id', controller.updateRoomEquipment);
app.delete('/api/schedules/admin/room-equipment/:id', controller.deleteRoomEquipment);

app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'service-schedules',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

app.listen(PORT, async () => {
  console.log(`\n🚀 service-schedules running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready!\n`);
});
