import api from './api';

const schedulesService = {
  // Create schedule proposal (teacher)
  createProposal: async (departmentId, payload) => {
    try {
      const response = await api.post('/api/schedules/proposals', { departmentId, payload });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get proposals for department (director)
  getDepartmentProposals: async (departmentId) => {
    try {
      const response = await api.get(`/api/schedules/proposals/${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Approve proposal (director)
  approveProposal: async (proposalId, comment) => {
    try {
      const response = await api.patch(`/api/schedules/proposals/${proposalId}/approve`, { comment });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Reject proposal (director)
  rejectProposal: async (proposalId, comment) => {
    try {
      const response = await api.patch(`/api/schedules/proposals/${proposalId}/reject`, { comment });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Create schedule (director)
  createSchedule: async (courseId, groupId, roomId, date, startTime, endTime, dayOfWeek, departmentId) => {
    try {
      const response = await api.post('/api/schedules', {
        courseId,
        groupId,
        roomId,
        date,
        startTime,
        endTime,
        dayOfWeek,
        departmentId
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get conflicts (director)
  getConflicts: async (departmentId) => {
    try {
      const response = await api.get(`/api/schedules/conflicts?departmentId=${departmentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get schedules
  getSchedules: async (params = {}) => {
    try {
      const queryString = new URLSearchParams(params).toString();
      const response = await api.get(`/api/schedules?${queryString}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
};

export default schedulesService;

