import api from './api';
import {
  departementService,
  specialiteService,
  matiereService,
  groupeService,
  salleService
} from './referentielService';

const parseAxiosError = (error) => {
  if (!error) return 'Données indisponibles';

  const response = error.response;
  const data = response?.data;

  if (data?.message) {
    return data.message;
  }

  if (response?.status === 404) {
    return 'Ressource introuvable';
  }

  if (error.code === 'ECONNREFUSED') {
    return 'Service indisponible (connexion refusée)';
  }

  if (error.code === 'ENOTFOUND') {
    return 'Service introuvable';
  }

  if (response?.status === 503) {
    return 'Service temporairement indisponible';
  }

  if (error.message) {
    return error.message;
  }

  return 'Erreur inconnue';
};

const getCountFromResponse = (response) => {
  if (!response) return null;
  const headers = response.headers || {};
  const totalHeader = headers['x-total-count'] ?? headers['X-Total-Count'];
  const parsedTotal = Number(totalHeader);
  if (Number.isFinite(parsedTotal)) {
    return parsedTotal;
  }

  if (Array.isArray(response.data)) {
    return response.data.length;
  }

  if (response.data && typeof response.data.total === 'number') {
    return response.data.total;
  }

  return null;
};

const settleRequests = async (requests) => {
  const results = await Promise.allSettled(requests.map((req) => req.promise()));
  const successes = {};
  const failures = {};

  results.forEach((result, index) => {
    const { key, onSuccess } = requests[index];
    if (result.status === 'fulfilled') {
      const payload = onSuccess(result.value);
      if (payload !== undefined) {
        successes[key] = payload;
      }
    } else {
      failures[key] = parseAxiosError(result.reason);
    }
  });

  return {
    successes,
    failures,
    failedCount: Object.keys(failures).length,
    total: requests.length
  };
};

const fetchAdminOverview = async () => {
  const requests = [
    {
      key: 'departements',
      promise: () => departementService.getAll({ page: 1, pageSize: 1 }),
      onSuccess: (response) => getCountFromResponse(response)
    },
    {
      key: 'specialites',
      promise: () => specialiteService.getAll({ page: 1, pageSize: 1 }),
      onSuccess: (response) => getCountFromResponse(response)
    },
    {
      key: 'matieres',
      promise: () => matiereService.getAll({ page: 1, pageSize: 1 }),
      onSuccess: (response) => getCountFromResponse(response)
    },
    {
      key: 'groupes',
      promise: () => groupeService.getAll({ page: 1, pageSize: 1 }),
      onSuccess: (response) => getCountFromResponse(response)
    },
    {
      key: 'salles',
      promise: () => salleService.getAll({ page: 1, pageSize: 1 }),
      onSuccess: (response) => getCountFromResponse(response)
    }
  ];

  const { successes, failures, failedCount, total } = await settleRequests(requests);

  return {
    counts: successes,
    failures,
    failedCount,
    totalRequests: total
  };
};

const fetchStudentOverview = async (studentId) => {
  const requests = [
    {
      key: 'courses',
      promise: () => api.get(`/api/courses/student/${studentId}`),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'schedule',
      promise: () => api.get(`/api/schedules/today/${studentId}`),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'weeklySchedule',
      promise: () => api.get(`/api/schedules/student/${studentId}`),
      onSuccess: (response) => response.data?.sessions || []
    },
    {
      key: 'grades',
      promise: () => api.get(`/api/grades/student/${studentId}`),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'exams',
      promise: () => api.get(`/api/exams/student/${studentId}`),
      onSuccess: (response) => response.data || []
    }
  ];

  const { successes, failures, failedCount, total } = await settleRequests(requests);

  return {
    data: successes,
    failures,
    failedCount,
    totalRequests: total
  };
};

const fetchTeacherOverview = async (teacherId) => {
  const requests = [
    {
      key: 'courses',
      promise: () => api.get(`/api/courses/teacher/${teacherId}`),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'schedule',
      promise: () => api.get(`/api/schedules/today/${teacherId}`),
      onSuccess: (response) => response.data || []
    }
  ];

  const { successes, failures, failedCount, total } = await settleRequests(requests);

  return {
    data: successes,
    failures,
    failedCount,
    totalRequests: total
  };
};

const fetchStaffOverview = async (userId) => {
  const requests = [
    {
      key: 'departements',
      promise: () => departementService.getAll({ page: 1, pageSize: 50 }),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'salles',
      promise: () => salleService.getAll({ page: 1, pageSize: 50 }),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'tasks',
      promise: () => api.get(`/api/tasks?userId=${userId}`),
      onSuccess: (response) => response.data || []
    },
    {
      key: 'activities',
      promise: () => api.get('/api/activity-log'),
      onSuccess: (response) => response.data || []
    }
  ];

  const { successes, failures, failedCount, total } = await settleRequests(requests);

  return {
    data: successes,
    failures,
    failedCount,
    totalRequests: total
  };
};

export default {
  fetchAdminOverview,
  fetchStudentOverview,
  fetchTeacherOverview,
  fetchStaffOverview
};
