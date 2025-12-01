import api from './api';

const directorsService = {
  // Get all directors (admin only)
  getAllDirectors: async () => {
    try {
      const response = await api.get('/api/directors');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Check if user is director of a department
  checkDirectorAccess: async (departmentId) => {
    try {
      const response = await api.get(`/api/directors/check/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get departments where user is director
  getMyDepartments: async () => {
    try {
      const response = await api.get('/api/directors/my-departments');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Assign user as director (admin only)
  assignDirector: async (userId, departmentId) => {
    try {
      const response = await api.post('/api/directors', { userId, departmentId });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Remove director assignment (admin only)
  removeDirector: async (directorId) => {
    try {
      const response = await api.delete(`/api/directors/${directorId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
};

export default directorsService;

