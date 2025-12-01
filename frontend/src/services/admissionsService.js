import api from './api';

const admissionsService = {
  // Check if student is eligible for master program
  checkEligibility: async (departmentId) => {
    try {
      const response = await api.get(`/api/admissions/eligibility/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Submit master application (student)
  submitApplication: async (departmentId, year, gpa, motivation, dossierUrl) => {
    try {
      const response = await api.post('/api/admissions/apply', {
        departmentId,
        year,
        gpa,
        motivation,
        dossierUrl
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get student's applications
  getMyApplications: async () => {
    try {
      const response = await api.get('/api/admissions/my-applications');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get all applications for a department (director/admin)
  getDepartmentApplications: async (departmentId, year, round) => {
    try {
      const params = new URLSearchParams();
      if (year) params.append('year', year);
      if (round) params.append('round', round);
      
      const response = await api.get(`/api/admissions/department/${departmentId}?${params.toString()}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Review application (director/admin)
  reviewApplication: async (applicationId, decision, comment) => {
    try {
      const response = await api.post(`/api/admissions/review/${applicationId}`, {
        decision,
        comment
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get master rules (admin)
  getMasterRules: async () => {
    try {
      const response = await api.get('/api/admissions/rules');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Update master rule (admin)
  updateMasterRule: async (ruleId, minGpa, prerequisites) => {
    try {
      const response = await api.put(`/api/admissions/rules/${ruleId}`, {
        minGpa,
        prerequisites
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get master quotas (admin)
  getMasterQuotas: async () => {
    try {
      const response = await api.get('/api/admissions/quotas');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Update master quota (admin)
  updateMasterQuota: async (quotaId, total, reserved) => {
    try {
      const response = await api.put(`/api/admissions/quotas/${quotaId}`, {
        total,
        reserved
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
};

export default admissionsService;

