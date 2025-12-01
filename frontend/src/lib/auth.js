// Frontend Authentication Helper (No Supabase - Pure API)
import api from '../services/api';

// Register user
export async function register(userData) {
  try {
    const response = await api.post('/auth/register', userData);
    return { data: response.data, error: null };
  } catch (error) {
    return { 
      data: null, 
      error: error.response?.data || { message: 'Registration failed' }
    };
  }
}

// Login user
export async function login(email, password) {
  try {
    const response = await api.post('/auth/login', { email, password });
    
    // Store token in localStorage
    if (response.data.accessToken) {
      localStorage.setItem('accessToken', response.data.accessToken);
      localStorage.setItem('user', JSON.stringify(response.data.user));
      
      // Store token expiration time (24 hours from now)
      // expiresIn is in seconds, convert to milliseconds
      const expiresInSeconds = response.data.expiresIn || (24 * 60 * 60); // Default to 24 hours in seconds
      const expiryTime = Date.now() + (expiresInSeconds * 1000); // Convert seconds to milliseconds
      localStorage.setItem('tokenExpiry', expiryTime.toString());
    }
    
    return { data: response.data, error: null };
  } catch (error) {
    return { 
      data: null, 
      error: error.response?.data || { message: 'Login failed' }
    };
  }
}

// Logout user
export async function logout() {
  try {
    await api.post('/auth/logout');
  } catch (error) {
    console.error('Logout error:', error);
  } finally {
    // Always clear local storage
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    localStorage.removeItem('tokenExpiry');
  }
}

// Get current user
export async function getCurrentUser() {
  try {
    const token = localStorage.getItem('accessToken');
    if (!token) {
      return { data: null, error: null };
    }
    
    const response = await api.get('/auth/me');
    return { data: response.data, error: null };
  } catch (error) {
    // NEVER clear localStorage here - let the calling code decide
    // This prevents accidental logout on network errors or temporary API issues
    // The AuthProvider will handle clearing localStorage if needed
    
    // Only log the error for debugging
    if (error.response?.status === 401) {
      const errorMessage = error.response?.data?.message || error.message || '';
      const isServiceError = errorMessage.includes('Service Unavailable') || 
                           errorMessage.includes('microservice') ||
                           errorMessage.includes('temporairement') ||
                           errorMessage.includes('timeout') ||
                           errorMessage.includes('ECONNREFUSED') ||
                           errorMessage.includes('ENOTFOUND');
      
      // Don't clear localStorage - let AuthProvider decide based on context
      if (!isServiceError) {
        console.warn('getCurrentUser: Received 401, but not clearing localStorage (let AuthProvider handle it)');
      }
    }
    
    return { 
      data: null, 
      error: error.response?.data || { message: 'Failed to get user' }
    };
  }
}

// Check if user is authenticated
export function isAuthenticated() {
  return !!localStorage.getItem('accessToken');
}

// Get stored user
export function getStoredUser() {
  try {
    const userStr = localStorage.getItem('user');
    if (!userStr) {
      return null;
    }
    return JSON.parse(userStr);
  } catch (error) {
    console.error('Error parsing stored user from localStorage:', error);
    // Clear corrupted data
    localStorage.removeItem('user');
    localStorage.removeItem('accessToken');
    localStorage.removeItem('tokenExpiry');
    return null;
  }
}

