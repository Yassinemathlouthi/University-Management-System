import api from './api';
import { buildQueryParams } from './httpHelpers';

export const profileService = {
  getMe: () => api.get('/api/profil/me'),
  updateMe: (payload) => api.put('/api/profil/me', payload),
  getHistory: (scope = 'me', params = {}) => {
    const target = scope === 'me' ? 'me' : scope;
    return api.get(`/api/profil/${target}/history${buildQueryParams(params)}`);
  },
  getById: (userId) => api.get(`/api/profil/${userId}`),
  updateUser: (userId, payload) => api.put(`/api/profil/${userId}`, payload)
};

export default profileService;
