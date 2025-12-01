// Service Admissions - Master Applications Microservice
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const controller = require('./controller');
const { testConnection } = require('./db');

const app = express();
const PORT = process.env.PORT || 5015;
const JWT_SECRET = process.env.JWT_SECRET || '0958e13525d92276494083de1b87f3e9bcac58961c89539f12cb345209b4faedfa3a3cd7ce8f708260c10ba7ea7a277b7a06ec853016a4079930dc12b1a53295c9a4342b569b07d57d46d56578915d52bda22f82cee61ff7ddd0e9bf843d689b190fce594edd2d6af8ab4f64f64bad962608c64825fa3176db62a716ecd5cd98c0ec701a7a7dc484063c791bcf6a7f9ee8d3428e4ab53b314c3d577998cb3a1effcdb2c7166274389ed0b674249f2f9d30b209bd71145df0a0603e1ac3453fdbdf217e9de78749ecbf70f09b8fea0d84339cb4930c6833d0d74f51d272d153c5c282156a0545ce6352878f9bcedd0837f2fd6c46858d99ab8dd72bbee0d3bbeb';

// Middleware
app.use(cors());
app.use(express.json());

// JWT Authentication Middleware
app.use((req, res, next) => {
  const authHeader = req.headers.authorization;
  
  if (authHeader && authHeader.startsWith('Bearer ')) {
    try {
      const token = authHeader.substring(7);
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
    }
  }
  
  next();
});

// Student routes (matching frontend service)
app.get('/api/admissions/eligibility/:departmentId', controller.checkEligibility);
app.post('/api/admissions/apply', controller.submitApplication);
app.get('/api/admissions/my-applications', controller.getMyApplications);

// Director/Admin routes  
app.get('/api/admissions/department/:departmentId', controller.getDepartmentApplications);
app.post('/api/admissions/review/:applicationId', controller.reviewApplication);

// Quotas and rules
app.get('/api/admissions/rules', controller.getAllRules);
app.put('/api/admissions/rules/:ruleId', controller.updateRules);
app.get('/api/admissions/quotas', controller.getAllQuotas);
app.put('/api/admissions/quotas/:quotaId', controller.updateQuota);

// Health check
app.get('/health', (req, res) => {
  res.json({ 
    status: 'OK', 
    service: 'Service Admissions',
    port: PORT,
    timestamp: new Date().toISOString()
  });
});

// Start server
app.listen(PORT, async () => {
  console.log(`\n🎓 Service Admissions running on port ${PORT}`);
  await testConnection();
  console.log(`✨ Ready to manage master applications!\n`);
});

