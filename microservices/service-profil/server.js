// Service Profil - Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection, healthCheck } = require('./db');

const app = express();
const PORT = process.env.PORT || 5006;

// Middleware
app.use(cors());
app.use(express.json());

// Routes
app.get('/api/profil/me', controller.getMyProfile);
app.put('/api/profil/me', controller.updateMyProfile);
app.get('/api/profil/:userId', controller.getUserProfile);
app.put('/api/profil/:userId', controller.updateUserProfile);

// Health check with database status
app.get('/health', (req, res) => {
  healthCheck()
    .then((result) => {
      res.json({
        status: result.healthy ? 'OK' : 'DEGRADED',
        service: 'Service Profil',
        port: PORT,
        database: result.healthy ? 'connected' : 'disconnected',
        poolStats: result.stats,
        timestamp: new Date().toISOString()
      });
    })
    .catch((error) => {
      res.status(500).json({
        status: 'ERROR',
        service: 'Service Profil',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    });
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n🚀 Service Profil running on port ${PORT}`);
  await testConnection();
  console.log('✨ Ready to serve user profiles!\n');
});

