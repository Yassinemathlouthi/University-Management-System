import api from './api';

const deptAnalyticsService = {
  // Get department overview (director)
  getDepartmentOverview: async (departmentId) => {
    try {
      const response = await api.get(`/api/dept-analytics/overview/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get student performance stats (director)
  getStudentPerformance: async (departmentId, year) => {
    try {
      const params = year ? `?year=${year}` : '';
      const response = await api.get(`/api/dept-analytics/performance/${departmentId}${params}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get room occupancy stats (director)
  getRoomOccupancy: async (departmentId) => {
    try {
      const response = await api.get(`/api/dept-analytics/rooms/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get teacher workload (director)
  getTeacherLoad: async (departmentId) => {
    try {
      const response = await api.get(`/api/dept-analytics/teachers/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get absence summary (director)
  getAbsenceSummary: async (departmentId) => {
    try {
      const response = await api.get(`/api/dept-analytics/absences/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
};

export default deptAnalyticsService;

