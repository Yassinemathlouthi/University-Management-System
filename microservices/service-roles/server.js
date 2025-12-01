require('dotenv').config();
const express = require('express');
const cors = require('cors');
const controller = require('./controller');
const { testConnection, healthCheck } = require('./db');

const app = express();
const PORT = process.env.PORT || 5007;

app.use(cors());
app.use(express.json());

app.get('/api/roles', controller.listRoles);
app.get('/api/roles/:id', controller.getRoleById);
app.post('/api/roles', controller.createRole);
app.put('/api/roles/:id', controller.updateRole);
app.delete('/api/roles/:id', controller.deleteRole);

// User management routes
app.get('/api/users', controller.listUsers);
// Specific routes MUST come before parameterized routes
app.get('/api/users/staff', controller.getStaffList);
app.post('/api/users/validate-email', controller.validateEmail);
app.post('/api/users/generate-code', controller.generateUserCode);
app.post('/api/users/generate-email', controller.generateUniqueEmail);
app.post('/api/users/generate-password', controller.generateSecurePassword);
app.post('/api/users/generate-credentials', controller.generateCredentials);
// Parameterized routes come after
app.get('/api/users/:userId', controller.getUserById);
app.post('/api/users', controller.createUser);
app.put('/api/users/:userId', controller.updateUser);
app.delete('/api/users/:userId', controller.deleteUser);

// Dropdown data routes
app.get('/api/departments', controller.getDepartments);
app.get('/api/programs', controller.getPrograms);
app.get('/api/levels', controller.getLevels);
app.get('/api/groups', controller.getGroups);

// User roles management
app.get('/api/users/:userId/roles', controller.getUserRoles);
app.put('/api/users/:userId/roles', controller.assignRolesToUser);
app.post('/api/users/:userId/roles', controller.addRoleToUser); // Add single role
app.delete('/api/users/:userId/roles/:roleId', controller.removeRoleFromUser); // Remove single role

app.get('/api/directors', controller.listDirectors);
app.get('/api/directors/check/:departmentId', controller.checkDirectorAccess);
app.get('/api/directors/my-departments', controller.getMyDepartments);
app.post('/api/directors', controller.assignDirector);
app.delete('/api/directors/:directorId', controller.removeDirector);

// Staff task management routes
app.post('/api/tasks', controller.createTask);
app.get('/api/tasks', controller.getStaffTasks);
app.get('/api/tasks/:taskId', controller.getTaskById);
app.patch('/api/tasks/:taskId/status', controller.updateTaskStatus);

app.get('/health', (req, res) => {
  healthCheck()
    .then((result) => {
      res.json({
        status: result.healthy ? 'OK' : 'DEGRADED',
        service: 'Service Roles',
        port: PORT,
        database: result.healthy ? 'connected' : 'disconnected',
        poolStats: result.stats,
        timestamp: new Date().toISOString()
      });
    })
    .catch((error) => {
      res.status(500).json({
        status: 'ERROR',
        service: 'Service Roles',
        error: error.message,
        timestamp: new Date().toISOString()
      });
    });
});

app.listen(PORT, async () => {
  console.log(`\n🚀 Service Roles running on port ${PORT}`);
  await testConnection();
  console.log('✨ Ready to manage roles and permissions!\n');
});

