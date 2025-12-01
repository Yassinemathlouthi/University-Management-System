require('dotenv').config();
const express = require('express');
const cors = require('cors');
const { createProxyMiddleware } = require('http-proxy-middleware');
const rateLimit = require('express-rate-limit');
const authController = require('./auth-controller');
const { requireAuth } = require('./auth-middleware');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5000;

// ==================== CIRCUIT BREAKER PATTERN ====================
const circuitBreakers = {};

class CircuitBreaker {
  constructor(serviceName) {
    this.serviceName = serviceName;
    this.failureCount = 0;
    this.successCount = 0;
    this.state = 'CLOSED'; // CLOSED, OPEN, HALF_OPEN
    this.lastFailureTime = null;
    this.failureThreshold = 5; // Open circuit after 5 failures
    this.successThreshold = 2; // Close circuit after 2 successes
    this.timeout = 30000; // 30 seconds before trying again
  }

  canAttempt() {
    const now = Date.now();
    
    if (this.state === 'CLOSED') {
      return true;
    }
    
    if (this.state === 'OPEN') {
      if (now - this.lastFailureTime > this.timeout) {
        this.state = 'HALF_OPEN';
        this.successCount = 0;
        return true;
      }
      return false;
    }
    
    if (this.state === 'HALF_OPEN') {
      return true;
    }
    
    return false;
  }

  recordSuccess() {
    this.failureCount = 0;
    
    if (this.state === 'HALF_OPEN') {
      this.successCount++;
      if (this.successCount >= this.successThreshold) {
        this.state = 'CLOSED';
        console.log(`[Circuit Breaker] ${this.serviceName} circuit CLOSED - service recovered`);
      }
    }
  }

  recordFailure() {
    this.failureCount++;
    this.lastFailureTime = Date.now();
    
    if (this.failureCount >= this.failureThreshold && this.state !== 'OPEN') {
      this.state = 'OPEN';
      console.log(`[Circuit Breaker] ${this.serviceName} circuit OPENED - too many failures`);
    }
  }

  getState() {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
      lastFailureTime: this.lastFailureTime
    };
  }
}

// Initialize circuit breakers for each service
const initializeCircuitBreakers = () => {
  Object.keys(services).forEach(serviceName => {
    circuitBreakers[serviceName] = new CircuitBreaker(serviceName);
  });
};

// ==================== RATE LIMITING ====================
// DEVELOPMENT MODE: Rate limiting disabled for testing
// In production, re-enable these limits for security

const isDevelopment = process.env.NODE_ENV === 'development' || true;

// Rate limiting for API routes (exclude health checks)
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDevelopment ? 10000 : 100, // No limit in development
  skip: (req) => {
    // Skip rate limiting for health checks
    return req.path === '/health' || req.path.startsWith('/health/');
  }
});

// Auth rate limiting - very permissive in development
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDevelopment ? 10000 : 50, // No limit in development
  message: {
    error: 'TooManyRequests',
    message: 'Trop de tentatives. Veuillez réessayer plus tard.'
  }
});

// Rate limiter for messaging
const messagingLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: isDevelopment ? 1000 : 30, // No limit in development
  message: {
    error: 'TooManyRequests',
    message: 'Trop de messages envoyés. Réessayez dans 1 minute.'
  }
});

// Rate limiter for notifications
const notificationsLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 50, // 50 requests per minute
  message: {
    error: 'TooManyRequests',
    message: 'Trop de requêtes. Réessayez dans 1 minute.'
  }
});

// Apply rate limiting (health checks excluded automatically)
app.use('/api', apiLimiter);
app.use('/api/messaging', messagingLimiter);
app.use('/api/notifications', notificationsLimiter);

// ==================== MIDDLEWARE ====================
// CORS configuration - expose custom headers to frontend
app.use(cors({
  origin: true, // Allow all origins in development
  credentials: true,
  exposedHeaders: ['X-Total-Count', 'X-Page', 'X-Page-Size'] // Expose pagination headers
}));
app.use(express.json());

// ==================== PUBLIC ROUTES (No Auth Required) ====================
// Health check with database status (NO AUTH REQUIRED)
const { healthCheck } = require('./db');
app.get('/health', async (req, res) => {
  try {
    const dbHealth = await healthCheck();
    res.json({ 
      status: dbHealth.healthy ? 'OK' : 'DEGRADED', 
      service: 'API Gateway',
      port: PORT,
      database: dbHealth.healthy ? 'connected' : 'disconnected',
      poolStats: dbHealth.stats,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(500).json({
      status: 'ERROR',
      service: 'API Gateway',
      error: error.message,
      timestamp: new Date().toISOString()
    });
  }
});

// Auth routes (before JWT middleware)
app.post('/auth/register', authLimiter, authController.register);
app.post('/auth/login', authLimiter, authController.login);
app.post('/auth/logout', authController.logout);

// ==================== PROTECTED ROUTES (Auth Required) ====================
// Selective auth middleware - only apply to protected routes
const requireAuthSelective = (req, res, next) => {
  // Skip auth for health checks and public auth endpoints (login, register, logout)
  const publicPaths = ['/health', '/auth/login', '/auth/register', '/auth/logout'];
  const isPublic = publicPaths.includes(req.path) || req.path.startsWith('/health/');
  
  if (isPublic) {
    return next();
  }
  
  // Apply auth for all other routes (including /auth/me)
  return requireAuth(req, res, next);
};

app.use(requireAuthSelective);

// Protected auth routes (after JWT middleware)
app.get('/auth/me', authController.me);

// Connection pool stats endpoint (admin only)
app.get('/api/admin/pool-stats', async (req, res) => {
  try {
    const { getPoolStats } = require('./db');
    const stats = getPoolStats();
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to get pool stats', message: error.message });
  }
});

// Middleware to attach user info to headers for microservices
app.use((req, res, next) => {
  if (req.user) {
    req.headers['x-user-id'] = req.user.userId;
    req.headers['x-user-email'] = req.user.email;
    req.headers['x-user-roles'] = req.user.roles ? req.user.roles.join(',') : '';
  }
  next();
});

// Logging middleware
app.use((req, res, next) => {
  console.log(`[${new Date().toISOString()}] ${req.method} ${req.path}`);
  next();
});

// ==================== SERVICE REGISTRY ====================
const services = {
  departements: process.env.SERVICE_DEPARTEMENTS_URL || 'http://localhost:5001',
  specialites: process.env.SERVICE_SPECIALITES_URL || 'http://localhost:5002',
  matieres: process.env.SERVICE_MATIERES_URL || 'http://localhost:5003',
  groupes: process.env.SERVICE_GROUPES_URL || 'http://localhost:5004',
  salles: process.env.SERVICE_SALLES_URL || 'http://localhost:5005',
  profil: process.env.SERVICE_PROFIL_URL || 'http://localhost:5006',
  roles: process.env.SERVICE_ROLES_URL || 'http://localhost:5007',
  courses: process.env.SERVICE_COURSES_URL || 'http://localhost:5008',
  grades: process.env.SERVICE_GRADES_URL || 'http://localhost:5010',
  schedules: process.env.SERVICE_SCHEDULES_URL || 'http://localhost:5011',
  attendance: process.env.SERVICE_ATTENDANCE_URL || 'http://localhost:5012',
  notifications: process.env.SERVICE_NOTIFICATIONS_URL || 'http://localhost:5013',
  messaging: process.env.SERVICE_MESSAGING_URL || 'http://localhost:5014',
  admissions: process.env.SERVICE_ADMISSIONS_URL || 'http://localhost:5015',
  deptAnalytics: process.env.SERVICE_DEPT_ANALYTICS_URL || 'http://localhost:5016',
  students: process.env.SERVICE_STUDENTS_URL || 'http://localhost:5017',
  pfe: process.env.SERVICE_PFE_URL || 'http://localhost:5018',
  specialtyRequests: process.env.SERVICE_SPECIALTY_REQUESTS_URL || 'http://localhost:5019',
  specialtySelection: process.env.SERVICE_SPECIALTY_SELECTION_URL || 'http://localhost:5020',
  exams: process.env.SERVICE_EXAMS_URL || 'http://localhost:5021'
};

// Initialize circuit breakers after services are defined
initializeCircuitBreakers();

// ==================== PROXY CONFIGURATION ====================
// Create proxy options for a specific route (not all routes)
const proxyOptions = (target, serviceName, routePath) => ({
  target,
  changeOrigin: true,
  timeout: 10000, // 10 second timeout
  proxyTimeout: 10000,
  // Keep the path as-is, don't rewrite (services expect /api/xxx paths)
  pathRewrite: {},
  onError: (err, req, res) => {
    const breaker = circuitBreakers[serviceName];
    if (breaker) {
      breaker.recordFailure();
    }
    
    console.error(`[Proxy Error] ${serviceName}: ${err.message}`);
    
    // Don't try to send response if headers already sent
    if (res.headersSent) {
      return;
    }
    
    // Determine error type for better error messages
    let errorType = 'service';
    let errorMessage = `Le microservice ${serviceName} est temporairement indisponible`;
    
    if (err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
      errorType = 'connection';
      errorMessage = `Le service ${serviceName} n'est pas démarré ou n'est pas accessible. Vérifiez que le service est en cours d'exécution sur le port configuré.`;
    } else if (err.code === 'ETIMEDOUT' || err.message.includes('timeout')) {
      errorType = 'timeout';
      errorMessage = `Le service ${serviceName} a mis trop de temps à répondre. Le service peut être surchargé ou la connexion à la base de données est lente.`;
    } else if (err.message && err.message.includes('database') || err.message.includes('MySQL')) {
      errorType = 'database';
      errorMessage = `Erreur de connexion à la base de données pour le service ${serviceName}. Vérifiez la configuration de la base de données.`;
    }
    
    // Check if circuit is open
    if (breaker && !breaker.canAttempt()) {
      return res.status(503).json({
        error: 'Service Unavailable',
        message: `Le service ${serviceName} est temporairement indisponible. Veuillez réessayer plus tard.`,
        service: serviceName,
        errorType: errorType,
        circuitState: breaker.getState(),
        retryAfter: Math.ceil((breaker.timeout - (Date.now() - breaker.lastFailureTime)) / 1000)
      });
    }
    
    res.status(503).json({
      error: 'Service Unavailable',
      message: errorMessage,
      service: serviceName,
      errorType: errorType,
      details: err.message
    });
  },
  onProxyReq: (proxyReq, req, res) => {
    const breaker = circuitBreakers[serviceName];
    
    // Check circuit breaker before making request
    if (breaker && !breaker.canAttempt()) {
      // Abort the proxy request to prevent it from continuing
      proxyReq.abort();
      
      // Only send response if headers haven't been sent yet
      if (!res.headersSent) {
        res.status(503).json({
          error: 'Service Unavailable',
          message: `Le service ${serviceName} est temporairement indisponible. Circuit ouvert.`,
          service: serviceName,
          circuitState: breaker.getState(),
          retryAfter: Math.ceil((breaker.timeout - (Date.now() - breaker.lastFailureTime)) / 1000)
        });
      }
      return;
    }
    
    console.log(`[Proxy] Routing ${req.method} ${req.path} → ${target} (${serviceName})`);
    
    // Add user info headers for authenticated requests
    if (req.user) {
      proxyReq.setHeader('x-user-id', req.user.userId);
      proxyReq.setHeader('x-user-email', req.user.email);
      proxyReq.setHeader('x-user-roles', req.user.roles ? req.user.roles.join(',') : '');
    }
    
    // Forward JSON body to target service when present (POST/PUT/PATCH)
    if (req.body && Object.keys(req.body).length) {
      try {
        const bodyData = JSON.stringify(req.body);
        proxyReq.setHeader('Content-Type', 'application/json');
        proxyReq.setHeader('Content-Length', Buffer.byteLength(bodyData));
        proxyReq.write(bodyData);
      } catch (e) {
        console.error('[Proxy] Failed to forward request body:', e.message);
      }
    }
  },
  onProxyRes: (proxyRes, req, res) => {
    const breaker = circuitBreakers[serviceName];
    
    // Record success if response is successful
    if (breaker && proxyRes.statusCode >= 200 && proxyRes.statusCode < 400) {
      breaker.recordSuccess();
    }
    
    // Record failure if response indicates error
    if (breaker && proxyRes.statusCode >= 500) {
      breaker.recordFailure();
    }
    
    // Forward important headers from microservice to client
    // These headers are used by the frontend for pagination and statistics
    // Only set headers if they haven't been sent yet
    if (!res.headersSent) {
      const headersToForward = [
        'X-Total-Count',
        'X-Page',
        'X-Page-Size',
        'Content-Type'
      ];
      
      headersToForward.forEach(headerName => {
        const headerValue = proxyRes.headers[headerName.toLowerCase()];
        if (headerValue !== undefined) {
          res.setHeader(headerName, headerValue);
        }
      });
    }
  }
});

// ==================== HEALTH CHECK ROUTES ====================
// Proxy health checks to individual services (no auth required)
const createHealthProxy = (targetUrl, serviceName) => {
  return createProxyMiddleware({
    target: targetUrl,
    changeOrigin: true,
    pathRewrite: { [`^/health/${serviceName}`]: '/health' },
    logLevel: 'warn',
    onError: (err, req, res) => {
      console.error(`[Health Check Error] ${serviceName}:`, err.message);
      res.status(503).json({
        status: 'ERROR',
        service: serviceName,
        error: err.message || 'Service unavailable'
      });
    }
  });
};

// Health check routes for all services
app.use('/health/departements', createHealthProxy(services.departements, 'departements'));
app.use('/health/specialites', createHealthProxy(services.specialites, 'specialites'));
app.use('/health/matieres', createHealthProxy(services.matieres, 'matieres'));
app.use('/health/groupes', createHealthProxy(services.groupes, 'groupes'));
app.use('/health/salles', createHealthProxy(services.salles, 'salles'));
app.use('/health/profil', createHealthProxy(services.profil, 'profil'));
app.use('/health/roles', createHealthProxy(services.roles, 'roles'));
app.use('/health/courses', createHealthProxy(services.courses, 'courses'));
app.use('/health/grades', createHealthProxy(services.grades, 'grades'));
app.use('/health/schedules', createHealthProxy(services.schedules, 'schedules'));
app.use('/health/attendance', createHealthProxy(services.attendance, 'attendance'));
app.use('/health/notifications', createHealthProxy(services.notifications, 'notifications'));
app.use('/health/messaging', createHealthProxy(services.messaging, 'messaging'));
app.use('/health/admissions', createHealthProxy(services.admissions, 'admissions'));
app.use('/health/deptAnalytics', createHealthProxy(services.deptAnalytics, 'deptAnalytics'));
app.use('/health/students', createHealthProxy(services.students, 'students'));
app.use('/health/pfe', createHealthProxy(services.pfe, 'pfe'));
app.use('/health/specialtyRequests', createHealthProxy(services.specialtyRequests, 'specialtyRequests'));
app.use('/health/specialtySelection', createHealthProxy(services.specialtySelection, 'specialtySelection'));

// ==================== ROUTE MICROSERVICES ====================
// Each route is proxied to its specific service with only its own path rewrite
app.use('/api/departements', createProxyMiddleware(proxyOptions(services.departements, 'departements', '/api/departements')));
app.use('/api/specialites', createProxyMiddleware(proxyOptions(services.specialites, 'specialites', '/api/specialites')));
app.use('/api/matieres', createProxyMiddleware(proxyOptions(services.matieres, 'matieres', '/api/matieres')));
app.use('/api/groupes', createProxyMiddleware(proxyOptions(services.groupes, 'groupes', '/api/groupes')));
app.use('/api/students', createProxyMiddleware(proxyOptions(services.students, 'students', '/api/students')));
app.use('/api/salles', createProxyMiddleware(proxyOptions(services.salles, 'salles', '/api/salles')));
app.use('/api/equipment-types', createProxyMiddleware(proxyOptions(services.schedules, 'schedules', '/api/equipment-types')));
app.use('/api/profil', createProxyMiddleware(proxyOptions(services.profil, 'profil', '/api/profil')));
app.use('/api/roles', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/roles')));
app.use('/api/users', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/users')));
app.use('/api/departments', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/departments')));
app.use('/api/programs', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/programs')));
app.use('/api/levels', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/levels')));
app.use('/api/groups', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/groups')));
app.use('/api/directors', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/directors')));
app.use('/api/teachers', createProxyMiddleware(proxyOptions(services.courses, 'courses', '/api/teachers')));
app.use('/api/courses', createProxyMiddleware(proxyOptions(services.courses, 'courses', '/api/courses')));
app.use('/api/grades', createProxyMiddleware(proxyOptions(services.grades, 'grades', '/api/grades')));
app.use('/api/schedules', createProxyMiddleware(proxyOptions(services.schedules, 'schedules', '/api/schedules')));
app.use('/api/tasks', createProxyMiddleware(proxyOptions(services.roles, 'roles', '/api/tasks')));
app.use('/api/activity-log', createProxyMiddleware(proxyOptions(services.schedules, 'schedules', '/api/activity-log')));
app.use('/api/attendance', createProxyMiddleware(proxyOptions(services.attendance, 'attendance', '/api/attendance')));
app.use('/api/teacher-absences', createProxyMiddleware(proxyOptions(services.attendance, 'attendance', '/api/teacher-absences')));

// SSE stream requires special handling - no buffering
app.get('/api/notifications/stream', requireAuth, async (req, res) => {
  const http = require('http');
  
  console.log(`[SSE] Establishing SSE connection for user ${req.user.userId}`);
  
  // Set SSE headers immediately
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders();
  
  // Forward request to notifications service
  const options = {
    hostname: 'localhost',
    port: 5013,
    path: `/api/notifications/stream?token=${req.query.token || ''}`,
    method: 'GET',
    headers: {
      'x-user-id': req.user.userId,
      'x-user-email': req.user.email,
      'x-user-roles': req.user.roles ? req.user.roles.join(',') : ''
    }
  };
  
  const proxyReq = http.request(options, (proxyRes) => {
    // Pipe the SSE stream directly to the client
    proxyRes.pipe(res);
  });
  
  proxyReq.on('error', (error) => {
    console.error('[SSE] Proxy error:', error);
    if (!res.headersSent) {
      res.status(503).json({ error: 'SSE connection failed' });
    }
  });
  
  // Handle client disconnect
  req.on('close', () => {
    console.log(`[SSE] Client disconnected for user ${req.user.userId}`);
    proxyReq.destroy();
  });
  
  proxyReq.end();
});

app.use('/api/notifications', createProxyMiddleware(proxyOptions(services.notifications, 'notifications', '/api/notifications')));
app.use('/api/messaging', createProxyMiddleware(proxyOptions(services.messaging, 'messaging', '/api/messaging')));
app.use('/api/admissions', createProxyMiddleware(proxyOptions(services.admissions, 'admissions', '/api/admissions')));
app.use('/api/dept-analytics', createProxyMiddleware(proxyOptions(services.deptAnalytics, 'deptAnalytics', '/api/dept-analytics')));
app.use('/api/specialty-requests', createProxyMiddleware(proxyOptions(services.specialtyRequests, 'specialtyRequests', '/api/specialty-requests')));
app.use('/api/specialty-selection', createProxyMiddleware(proxyOptions(services.specialtySelection, 'specialtySelection', '/api/specialty-selection')));
app.use('/api/exams', createProxyMiddleware(proxyOptions(services.exams, 'exams', '/api/exams')));

// ==================== ERROR HANDLERS ====================
// 404 handler
app.use('*', (req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: `La route ${req.originalUrl} n'existe pas`
  });
});

// Global error handler
app.use((err, req, res, next) => {
  console.error('[API Gateway Error]', err);
  res.status(err.status || 500).json({
    error: err.message || 'Internal Server Error',
    path: req.path
  });
});

// ==================== START SERVER ====================
app.listen(PORT, async () => {
  console.log(`\n🚀 API Gateway running on port ${PORT}`);
  
  // Test database connection
  await testConnection();
  
  console.log(`\n📡 Service Registry:`);
  Object.entries(services).forEach(([name, url]) => {
    console.log(`   - ${name.padEnd(15)} → ${url}`);
  });
  console.log(`\n✨ Ready to route requests!`);
  console.log(`🔌 Circuit breakers initialized for all services\n`);
});
