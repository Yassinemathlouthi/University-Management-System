import api from './api';
import { buildQueryParams } from './httpHelpers';

export const departementService = {
  getAll: (params = {}) => {
    const queryString = buildQueryParams(params);
    return api.get(`/api/departements${queryString ? '?' + queryString : ''}`);
  },
  getById: (id) => api.get(`/api/departements/${id}`),
  create: (data) => api.post('/api/departements', data),
  update: (id, data) => api.put(`/api/departements/${id}`, data),
  delete: (id) => api.delete(`/api/departements/${id}`),
  generateCode: (data) => api.post('/api/departements/generate-code', data),
};

export const specialiteService = {
  getAll: (params = {}) => {
    const queryString = buildQueryParams(params);
    return api.get(`/api/specialites${queryString ? '?' + queryString : ''}`);
  },
  getById: (id) => api.get(`/api/specialites/${id}`),
  create: (data) => api.post('/api/specialites', data),
  update: (id, data) => api.put(`/api/specialites/${id}`, data),
  delete: (id) => api.delete(`/api/specialites/${id}`),
  generateCode: (data) => api.post('/api/specialites/generate-code', data),
};

export const matiereService = {
  getAll: (params = {}) => {
    const queryString = buildQueryParams(params);
    return api.get(`/api/matieres${queryString ? '?' + queryString : ''}`);
  },
  getById: (id) => api.get(`/api/matieres/${id}`),
  create: (data) => api.post('/api/matieres', data),
  update: (id, data) => api.put(`/api/matieres/${id}`, data),
  delete: (id) => api.delete(`/api/matieres/${id}`),
  generateCode: (data) => api.post('/api/matieres/generate-code', data),
};

export const groupeService = {
  getAll: (params = {}) => {
    const queryString = buildQueryParams(params);
    return api.get(`/api/groupes${queryString ? '?' + queryString : ''}`);
  },
  getById: (id) => api.get(`/api/groupes/${id}`),
  getLevelsByProgram: (programId) => api.get(`/api/groupes/program/${programId}/levels`),
  getByLevel: (levelId) => api.get(`/api/groupes/level/${levelId}`),
  create: (data) => api.post('/api/groupes', data),
  update: (id, data) => api.put(`/api/groupes/${id}`, data),
  delete: (id) => api.delete(`/api/groupes/${id}`),
  generateCode: (data) => api.post('/api/groupes/generate-code', data),
};

export const salleService = {
  getAll: (params = {}) => {
    const queryString = buildQueryParams(params);
    return api.get(`/api/salles${queryString ? '?' + queryString : ''}`);
  },
  getById: (id) => api.get(`/api/salles/${id}`),
  create: (data) => api.post('/api/salles', data),
  update: (id, data) => api.put(`/api/salles/${id}`, data),
  delete: (id) => api.delete(`/api/salles/${id}`),
  generateCode: (data) => api.post('/api/salles/generate-code', data),
};

export const equipmentService = {
  getAll: () => api.get('/api/equipment-types'),
  getAvailableForRoom: (roomId) => api.get(`/api/equipment/available/${roomId}`),
  getRoomEquipment: (roomId) => api.get(`/api/rooms/${roomId}/equipment`),
  addToRoom: (roomId, data) => api.post(`/api/rooms/${roomId}/equipment`, data),
  updateRoomEquipment: (roomId, equipmentId, data) => api.put(`/api/rooms/${roomId}/equipment/${equipmentId}`, data),
  removeFromRoom: (roomId, equipmentId) => api.delete(`/api/rooms/${roomId}/equipment/${equipmentId}`),
};


