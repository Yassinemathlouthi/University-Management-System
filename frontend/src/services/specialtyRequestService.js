// Specialty Request Service - API integration for student specialty selection
import api from './api';
import { buildQueryParams } from './httpHelpers';

const BASE_PATH = '/api/specialty-requests';

/**
 * Check if current student is eligible to submit a specialty request
 * @returns {Promise<Object>} Eligibility data with available programs
 */
export const checkEligibility = async () => {
  const response = await api.get(`${BASE_PATH}/eligibility`);
  return response.data;
};

/**
 * Get current user's specialty requests
 * @returns {Promise<Array>} List of student's own requests
 */
export const getMyRequests = async () => {
  const response = await api.get(`${BASE_PATH}/my-requests`);
  return response.data;
};

/**
 * Get specific request by ID
 * @param {string} requestId - UUID of the request
 * @returns {Promise<Object>} Request details with evaluations
 */
export const getRequestById = async (requestId) => {
  const response = await api.get(`${BASE_PATH}/${requestId}`);
  return response.data;
};

/**
 * Submit a new specialty request
 * @param {Object} requestData - Request payload
 * @param {string} requestData.academicYear - e.g., "2024-2025"
 * @param {string} requestData.preferredProgramId - UUID of preferred specialty
 * @param {string} [requestData.alternateProgramId] - UUID of alternate specialty (optional)
 * @param {string} [requestData.studentComments] - Additional comments (optional)
 * @returns {Promise<Object>} Created request
 */
export const submitRequest = async (requestData) => {
  const response = await api.post(BASE_PATH, requestData);
  return response.data;
};

/**
 * Update an existing request (only if status is pending)
 * @param {string} requestId - UUID of the request
 * @param {Object} updateData - Fields to update
 * @param {string} [updateData.preferredProgramId] - New preferred specialty
 * @param {string} [updateData.alternateProgramId] - New alternate specialty
 * @param {string} [updateData.studentComments] - Updated comments
 * @returns {Promise<Object>} Updated request
 */
export const updateRequest = async (requestId, updateData) => {
  const response = await api.put(`${BASE_PATH}/${requestId}`, updateData);
  return response.data;
};

/**
 * Cancel a request (only if status is pending or under_review)
 * @param {string} requestId - UUID of the request
 * @returns {Promise<void>}
 */
export const cancelRequest = async (requestId) => {
  await api.delete(`${BASE_PATH}/${requestId}`);
};

// ============================================================================
// ADMIN ENDPOINTS
// ============================================================================

/**
 * Get all specialty requests (admin only)
 * @param {Object} params - Query parameters
 * @param {number} [params.page=1] - Page number
 * @param {number} [params.pageSize=25] - Items per page
 * @param {string} [params.search] - Search term (student name/email)
 * @param {string} [params.status] - Filter by status (pending, under_review, approved, rejected, cancelled)
 * @param {string} [params.departmentId] - Filter by department UUID
 * @param {string} [params.academicYear] - Filter by academic year (e.g., "2024-2025")
 * @returns {Promise<Object>} { data: Array, total: number, page: number, pageSize: number }
 */
export const getAllRequests = async (params = {}) => {
  const queryString = buildQueryParams(params);
  const response = await api.get(`${BASE_PATH}?${queryString}`);
  
  return {
    data: response.data,
    total: parseInt(response.headers['x-total-count'] || '0', 10),
    page: parseInt(response.headers['x-page'] || '1', 10),
    pageSize: parseInt(response.headers['x-page-size'] || '25', 10)
  };
};

/**
 * Evaluate a specialty request (approve or reject)
 * @param {string} requestId - UUID of the request
 * @param {Object} evaluationData - Evaluation details
 * @param {string} evaluationData.decision - 'approve' or 'reject'
 * @param {string} [evaluationData.comments] - Admin comments
 * @returns {Promise<Object>} Updated request with evaluation
 */
export const evaluateRequest = async (requestId, evaluationData) => {
  const response = await api.post(`${BASE_PATH}/${requestId}/evaluate`, evaluationData);
  return response.data;
};

/**
 * Get statistics for specialty requests
 * @param {Object} params - Query parameters
 * @param {string} [params.academicYear] - Filter by academic year
 * @param {string} [params.departmentId] - Filter by department
 * @returns {Promise<Object>} Statistics data
 */
export const getStatistics = async (params = {}) => {
  const queryString = buildQueryParams(params);
  const response = await api.get(`${BASE_PATH}/stats?${queryString}`);
  return response.data;
};

// ============================================================================
// HELPER FUNCTIONS
// ============================================================================

/**
 * Get student's GPA for eligibility check
 * @param {string} studentId - UUID of the student
 * @param {Object} params - Query parameters
 * @param {string} [params.levelId] - Filter by level
 * @param {string} [params.academicYear] - Filter by academic year
 * @returns {Promise<Object>} GPA data
 */
export const getStudentGPA = async (studentId, params = {}) => {
  const queryString = buildQueryParams(params);
  const response = await api.get(`/api/grades/students/${studentId}/gpa?${queryString}`);
  return response.data;
};

/**
 * Get student's key subjects grades for a program
 * @param {string} studentId - UUID of the student
 * @param {string} programId - UUID of the program
 * @returns {Promise<Object>} Key subjects grades data
 */
export const getKeySubjectsGrades = async (studentId, programId) => {
  const response = await api.get(`/api/grades/students/${studentId}/key-subjects?programId=${programId}`);
  return response.data;
};

/**
 * Check student eligibility for a specific program
 * @param {string} studentId - UUID of the student
 * @param {Object} eligibilityData - Eligibility check parameters
 * @param {string} eligibilityData.programId - UUID of the program
 * @param {number} [eligibilityData.minimumGPA=10.0] - Minimum required GPA
 * @param {string} [eligibilityData.levelId] - Level to check
 * @param {string} [eligibilityData.academicYear] - Academic year to check
 * @returns {Promise<Object>} Eligibility details
 */
export const checkProgramEligibility = async (studentId, eligibilityData) => {
  const response = await api.post(`/api/grades/students/${studentId}/check-eligibility`, eligibilityData);
  return response.data;
};

// ============================================================================
// STATUS AND UTILITY
// ============================================================================

/**
 * Get human-readable status label
 * @param {string} status - Request status
 * @returns {string} French label
 */
export const getStatusLabel = (status) => {
  const labels = {
    pending: 'En attente',
    under_review: 'En cours d\'examen',
    approved: 'Approuvée',
    rejected: 'Rejetée',
    cancelled: 'Annulée'
  };
  return labels[status] || status;
};

/**
 * Get status color for UI
 * @param {string} status - Request status
 * @returns {string} Tailwind color class
 */
export const getStatusColor = (status) => {
  const colors = {
    pending: 'yellow',
    under_review: 'blue',
    approved: 'green',
    rejected: 'red',
    cancelled: 'gray'
  };
  return colors[status] || 'gray';
};

/**
 * Check if request can be edited by student
 * @param {Object} request - Request object
 * @returns {boolean}
 */
export const canEditRequest = (request) => {
  return request.status === 'pending';
};

/**
 * Check if request can be cancelled by student
 * @param {Object} request - Request object
 * @returns {boolean}
 */
export const canCancelRequest = (request) => {
  return ['pending', 'under_review'].includes(request.status);
};

/**
 * Check if request can be evaluated by admin
 * @param {Object} request - Request object
 * @returns {boolean}
 */
export const canEvaluateRequest = (request) => {
  return ['pending', 'under_review'].includes(request.status);
};

export default {
  // Student endpoints
  checkEligibility,
  getMyRequests,
  getRequestById,
  submitRequest,
  updateRequest,
  cancelRequest,
  
  // Admin endpoints
  getAllRequests,
  evaluateRequest,
  getStatistics,
  
  // Helper endpoints
  getStudentGPA,
  getKeySubjectsGrades,
  checkProgramEligibility,
  
  // Utility functions
  getStatusLabel,
  getStatusColor,
  canEditRequest,
  canCancelRequest,
  canEvaluateRequest
};
