// Health Check Service for Frontend
import api from './api';

const SERVICE_PORTS = {
  departements: 5001,
  specialites: 5002,
  matieres: 5003,
  groupes: 5004,
  salles: 5005,
  profil: 5006,
  roles: 5007,
  courses: 5008,
  grades: 5010,
  schedules: 5011,
  attendance: 5012,
  notifications: 5013,
  messaging: 5014,
  admissions: 5015,
  deptAnalytics: 5016
};

const API_GATEWAY_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Check if a specific service is healthy
export async function checkServiceHealth(serviceName) {
  const port = SERVICE_PORTS[serviceName];
  if (!port) {
    return { healthy: false, error: 'Unknown service' };
  }

  try {
    // Try to check health via API Gateway proxy (if available)
    // Otherwise check directly
    const response = await fetch(`${API_GATEWAY_URL}/health/${serviceName}`, {
      method: 'GET',
      headers: {
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(3000) // 3 second timeout
    });

    if (response.ok) {
      const data = await response.json();
      return {
        healthy: data.status === 'OK' || data.status === 'DEGRADED',
        status: data.status,
        database: data.database,
        service: serviceName,
        port: port
      };
    }

    return { healthy: false, status: 'ERROR', service: serviceName, port: port };
  } catch (error) {
    // Try direct health check as fallback
    try {
      const directResponse = await fetch(`http://localhost:${port}/health`, {
        method: 'GET',
        signal: AbortSignal.timeout(2000)
      });

      if (directResponse.ok) {
        const data = await directResponse.json();
        return {
          healthy: data.status === 'OK' || data.status === 'DEGRADED',
          status: data.status,
          database: data.database,
          service: serviceName,
          port: port
        };
      }
    } catch (directError) {
      // Service is not responding
    }

    return {
      healthy: false,
      status: 'ERROR',
      service: serviceName,
      port: port,
      error: error.message || 'Service not responding'
    };
  }
}

// Check health of multiple services
export async function checkMultipleServices(serviceNames) {
  const checks = serviceNames.map(name => checkServiceHealth(name));
  const results = await Promise.allSettled(checks);
  
  return serviceNames.reduce((acc, name, index) => {
    const result = results[index];
    if (result.status === 'fulfilled') {
      acc[name] = result.value;
    } else {
      acc[name] = {
        healthy: false,
        status: 'ERROR',
        service: name,
        error: result.reason?.message || 'Check failed'
      };
    }
    return acc;
  }, {});
}

// Check health of all admin-related services
export async function checkAdminServicesHealth() {
  const adminServices = ['departements', 'specialites', 'matieres', 'groupes', 'salles', 'profil', 'roles'];
  return checkMultipleServices(adminServices);
}

// Get service status for display
export function getServiceStatusDisplay(health) {
  if (!health) return { text: 'Unknown', color: 'gray' };
  
  if (health.healthy && health.database === 'connected') {
    return { text: 'Online', color: 'green' };
  } else if (health.healthy && health.database === 'disconnected') {
    return { text: 'Degraded (DB)', color: 'yellow' };
  } else {
    return { text: 'Offline', color: 'red' };
  }
}

export default {
  checkServiceHealth,
  checkMultipleServices,
  checkAdminServicesHealth,
  getServiceStatusDisplay
};

