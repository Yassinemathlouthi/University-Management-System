// Service Specialty Requests - Server
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');
const { testConnection, healthCheck } = require('./db');
const {
  submitRequest,
  getMyRequests,
  getRequestById,
  updateRequest,
  cancelRequest,
  getAllRequests,
  evaluateRequest,
  getStatistics,
  checkEligibility
} = require('./controller');

const app = express();
const PORT = process.env.PORT || 5019;
const SERVICE_NAME = process.env.SERVICE_NAME || 'service-specialty-requests';

// ============================================================================
// Middleware
// ============================================================================

app.use(cors());
app.use(express.json());
app.use(morgan('combined'));

// Mock authentication middleware (replace with real JWT validation)
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.substring(7); // Remove 'Bearer ' prefix
      const jwt = require('jsonwebtoken');
      const JWT_SECRET = process.env.JWT_SECRET || 'b1f13b54889f0ed366a63125cbe3797cbecbe06b35a3952665d4537bfc045a2b';
      
      // Decode and verify JWT token
      const decoded = jwt.verify(token, JWT_SECRET);
      
      req.user = {
        id: decoded.id || decoded.userId || decoded.sub,
        email: decoded.email,
        role: decoded.role || 'student',
        roles: decoded.roles || []
      };
      
      console.log('[Auth] User authenticated:', req.user.id, req.user.email);
    } catch (error) {
      console.error('[Auth] JWT verification failed:', error.message);
      // Continue without user - endpoints will handle auth
    }
  } else {
    console.log('[Auth] No authorization header found');
  }
  next();
});

// ============================================================================
// Health Check
// ============================================================================

app.get('/health', async (req, res) => {
  try {
    const dbHealth = await healthCheck();
    res.json({
      status: 'UP',
      service: SERVICE_NAME,
      timestamp: new Date().toISOString(),
      database: dbHealth
    });
  } catch (error) {
    res.status(503).json({
      status: 'DOWN',
      service: SERVICE_NAME,
      timestamp: new Date().toISOString(),
      error: error.message
    });
  }
});

// ============================================================================
// Routes - Student Endpoints
// ============================================================================

// Check eligibility (must come before /:id route)
app.get('/api/specialty-requests/eligibility', checkEligibility);

// Get student's own requests
app.get('/api/specialty-requests/my-requests', getMyRequests);

// Submit new request
app.post('/api/specialty-requests', submitRequest);

// ============================================================================
// Routes - Admin Endpoints (must come before /:id routes)
// ============================================================================

// Get statistics (must come before /:id route)
app.get('/api/specialty-requests/stats', getStatistics);

// Get all requests (admin, with pagination/filters)
app.get('/api/specialty-requests', getAllRequests);

// Evaluate request
app.post('/api/specialty-requests/:id/evaluate', evaluateRequest);

// ============================================================================
// Routes - Generic/:id Endpoints (must come after specific routes)
// ============================================================================

// Get specific request
app.get('/api/specialty-requests/:id', getRequestById);

// Update request
app.put('/api/specialty-requests/:id', updateRequest);

// Cancel request
app.delete('/api/specialty-requests/:id', cancelRequest);

// ============================================================================
// Error Handling
// ============================================================================

app.use((req, res) => {
  res.status(404).json({
    error: 'Endpoint not found',
    path: req.path,
    method: req.method
  });
});

app.use((err, req, res, next) => {
  console.error('Unhandled error:', err);
  res.status(500).json({
    error: 'Internal server error',
    message: err.message
  });
});

// ============================================================================
// Server Startup
// ============================================================================

async function startServer() {
  try {
    // Test database connection
    await testConnection();
    console.log('✅ Database connection verified');

    // Start listening
    app.listen(PORT, () => {
      console.log(`🚀 ${SERVICE_NAME} running on port ${PORT}`);
      console.log(`📊 Health check: http://localhost:${PORT}/health`);
      console.log(`📝 API endpoints:`);
      console.log(`   Student:`);
      console.log(`     GET    /api/specialty-requests/eligibility`);
      console.log(`     GET    /api/specialty-requests/my-requests`);
      console.log(`     POST   /api/specialty-requests`);
      console.log(`     GET    /api/specialty-requests/:id`);
      console.log(`     PUT    /api/specialty-requests/:id`);
      console.log(`     DELETE /api/specialty-requests/:id`);
      console.log(`   Admin:`);
      console.log(`     GET    /api/specialty-requests`);
      console.log(`     GET    /api/specialty-requests/stats`);
      console.log(`     POST   /api/specialty-requests/:id/evaluate`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error.message);
    process.exit(1);
  }
}

startServer();

module.exports = app;
