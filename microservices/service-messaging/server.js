// Service Messaging - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5014;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/api/messaging/threads', controller.getUserThreads);
app.post('/api/messaging/threads', controller.createThread);
app.get('/api/messaging/threads/:id/messages', controller.getThreadMessages);
app.post('/api/messaging/threads/:id/messages', controller.sendMessage);
app.patch('/api/messaging/messages/:id/read', controller.markMessageAsRead);
app.patch('/api/messaging/threads/:id/read', controller.markThreadAsRead);
app.get('/api/messaging/threads/:id/participants', controller.getThreadParticipants);

// New role-based routes
app.get('/api/messaging/conversations/by-role', controller.getConversationsByRole);
app.get('/api/messaging/users/by-role', controller.getUsersByRole);
app.post('/api/messaging/threads/with-role', controller.createThreadWithRole);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'Service Messaging',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n🚀 Service Messaging running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready for internal messaging!\n`);
});

