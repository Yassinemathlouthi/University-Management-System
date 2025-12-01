// Service Dept Analytics - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5016;

// Middleware
app.use(cors());
app.use(express.json());

// Analytics routes
app.get('/api/dept-analytics/:departmentId/summary', controller.getDepartmentSummary);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'Service Dept Analytics',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n📊 Service Dept Analytics running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready to provide analytics!\n`);
});

