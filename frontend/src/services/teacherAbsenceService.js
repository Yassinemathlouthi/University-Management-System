import api from './api';
import { buildQueryParams } from './httpHelpers';

export const teacherAbsenceService = {
  submit: (payload) => api.post('/api/teacher-absences', payload),
  getMine: () => api.get('/api/teacher-absences/me'),
  list: (params = {}) => api.get(`/api/teacher-absences${buildQueryParams(params)}`),
  review: (absenceId, payload) => api.patch(`/api/teacher-absences/${absenceId}/status`, payload)
};

export default teacherAbsenceService;
