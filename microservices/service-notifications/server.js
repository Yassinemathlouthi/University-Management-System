// Service Notifications - Microservice with SSE
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { handleSSEConnection } = require('./sse');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5013;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/api/notifications', controller.getUserNotifications);
app.post('/api/notifications', controller.createNotification);
app.patch('/api/notifications/:id/read', controller.markAsRead);
app.get('/api/notifications/unread-count', controller.getUnreadCount);

// Bulk notifications (admin)
app.post('/api/notifications/bulk', controller.sendBulkNotifications);

// Notification preferences
app.get('/api/notifications/preferences', controller.getNotificationPreferences);
app.put('/api/notifications/preferences', controller.updateNotificationPreferences);

// Activity logs (admin)
app.get('/api/activity-logs', controller.getActivityLogs);
app.get('/api/activity-logs/user/:userId', controller.getUserActivityLog);
app.get('/api/activity-logs/entity/:entityType/:entityId', controller.getEntityActivityLog);

// Notification templates (admin)
app.get('/api/notifications/templates', controller.getNotificationTemplates);
app.post('/api/notifications/templates', controller.createNotificationTemplate);
app.put('/api/notifications/templates/:id', controller.updateNotificationTemplate);
app.delete('/api/notifications/templates/:id', controller.deleteNotificationTemplate);

// Specialty request notification routes
app.post('/api/notifications/specialty-request/submitted', controller.notifyRequestSubmitted);
app.post('/api/notifications/specialty-request/approved', controller.notifyRequestApproved);
app.post('/api/notifications/specialty-request/rejected', controller.notifyRequestRejected);
app.post('/api/notifications/specialty-request/under-review', controller.notifyRequestUnderReview);
app.post('/api/notifications/specialty-request/period-opening', controller.notifyPeriodOpening);
app.post('/api/notifications/specialty-request/period-closing', controller.notifyPeriodClosing);
app.post('/api/notifications/specialty-request/alternate-assigned', controller.notifyAlternateAssigned);

// SSE Stream endpoint
app.get('/api/notifications/stream', handleSSEConnection);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'Service Notifications',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n🚀 Service Notifications running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready to send real-time notifications!\n`);
  console.log(`📡 SSE endpoint: /api/notifications/stream\n`);
});

