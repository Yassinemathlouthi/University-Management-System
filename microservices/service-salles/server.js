require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { testConnection } = require('./db');
const controller = require('./controller');

const app = express();
const PORT = process.env.PORT || 5005;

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
      service: 'Salles Service',
      port: PORT,
      database: dbHealth.healthy ? 'connected' : 'disconnected',
      poolStats: dbHealth.stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      service: 'Salles Service',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Routes
app.get('/api/salles', controller.getAllRooms);
app.get('/api/salles/:id', controller.getRoomById);
app.get('/api/salles/:id/equipment', controller.getRoomEquipment);
app.get('/api/rooms/:id/equipment', controller.getRoomEquipment); // Alternative route for compatibility
app.post('/api/salles', controller.createRoom);
app.put('/api/salles/:id', controller.updateRoom);
app.delete('/api/salles/:id', controller.deleteRoom);
app.post('/api/salles/generate-code', controller.generateRoomCode);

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
    console.log(`\n🚪 Salles Service running on port ${PORT}`);
    console.log(`   Health: http://localhost:${PORT}/health`);
    console.log(`   Endpoints: /api/salles\n`);
  });
};

startServer();
