// Attendance Service
import api from './api';

export const attendanceService = {
  // Get student attendance records
  getStudentAttendance: async (studentId) => {
    try {
      const response = await api.get(`/api/attendance/student/${studentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Mark attendance (teacher/staff)
  markAttendance: async (attendanceData) => {
    try {
      const response = await api.post('/api/attendance/mark', attendanceData);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Submit absence excuse (student)
  submitExcuse: async (formData) => {
    try {
      const response = await api.post('/api/attendance/excuse', formData, {
        headers: {
          'Content-Type': 'multipart/form-data'
        }
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Review excuse (staff/admin)
  reviewExcuse: async (excuseId, status, comments) => {
    try {
      const response = await api.patch(`/api/attendance/excuse/${excuseId}`, { status, comments });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get elimination rules
  getEliminationRules: async (studentId) => {
    try {
      const response = await api.get(`/api/attendance/rules/${studentId}`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
};

