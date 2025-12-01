// Frontend API Service (No Supabase - Pure Axios)
import axios from 'axios';
import { buildQueryParams } from './httpHelpers';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Create axios instance with timeout
const api = axios.create({
  baseURL: API_URL,
  timeout: 30000, // 30 seconds timeout
  headers: {
    'Content-Type': 'application/json',
  },
});

// Retry configuration
const MAX_RETRIES = 3;
const RETRY_DELAY = 1000; // Initial delay in ms

// Token refresh state management
let refreshPromise = null;
let lastTokenCheck = 0;
const TOKEN_CHECK_INTERVAL = 30000; // Only check token once per 30 seconds
const TOKEN_REFRESH_THRESHOLD = 5 * 60 * 1000; // 5 minutes before expiration

// Calculate delay for exponential backoff
const getRetryDelay = (retryCount) => {
  return RETRY_DELAY * Math.pow(2, retryCount);
};

// Check if error is retryable
const isRetryableError = (error) => {
  if (!error.response) {
    // Network error or timeout - retry
    return true;
  }
  
  const status = error.response.status;
  // Retry on 5xx errors and 429 (rate limit), but NOT on 503 (service unavailable)
  return (status >= 500 && status !== 503) || status === 429;
};

// Detect error type
const getErrorType = (error) => {
  if (!error.response) {
    return 'network'; // Network error or timeout
  }
  
  const status = error.response.status;
  if (status === 401 || status === 403) {
    return 'auth'; // Authentication/authorization error
  }
  if (status === 503 || status === 502 || status === 504) {
    return 'service'; // Service unavailable error
  }
  if (status >= 500) {
    return 'server'; // Server error
  }
  return 'client'; // Client error (4xx)
};

// Retry request with exponential backoff
const retryRequest = async (config, retryCount = 0) => {
  if (retryCount >= MAX_RETRIES) {
    throw new Error('Max retries exceeded');
  }

  const delay = getRetryDelay(retryCount);
  await new Promise(resolve => setTimeout(resolve, delay));

  return api(config);
};

// Check if token is expired or about to expire
const isTokenExpiring = () => {
  const tokenExpiry = localStorage.getItem('tokenExpiry');
  if (!tokenExpiry) return true;
  
  const expiryTime = parseInt(tokenExpiry, 10);
  const now = Date.now();
  
  return (expiryTime - now) < TOKEN_REFRESH_THRESHOLD;
};

// Refresh token with caching to prevent multiple simultaneous attempts
const refreshToken = async () => {
  // If refresh is already in progress, return the existing promise
  if (refreshPromise) {
    return refreshPromise;
  }

  // Check if we recently checked the token (debouncing)
  const now = Date.now();
  if (now - lastTokenCheck < TOKEN_CHECK_INTERVAL) {
    return localStorage.getItem('accessToken');
  }

  lastTokenCheck = now;

  // Create refresh promise
  refreshPromise = (async () => {
    try {
      // Try to get current user which will refresh the token
      const response = await axios.get(`${API_URL}/auth/me`, {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('accessToken')}`
        },
        timeout: 10000
      });
      
      // If successful, token is still valid
      return localStorage.getItem('accessToken');
    } catch (error) {
      // Token is invalid, need to login again
      const errorType = getErrorType(error);
      if (errorType === 'auth') {
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
        localStorage.removeItem('tokenExpiry');
      }
      throw error;
    } finally {
      // Clear refresh promise after completion
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

// Request interceptor - Add auth token and check expiration (non-blocking)
api.interceptors.request.use(
  async (config) => {
    const token = localStorage.getItem('accessToken');
    
    // Add token to request immediately (non-blocking)
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    
    // Check token expiration in background (non-blocking)
    // Don't wait for refresh - let the request proceed with current token
    // If token is expired, the response interceptor will handle it
    if (token && isTokenExpiring()) {
      // Start refresh in background but don't block the request
      refreshToken().catch(error => {
        // Only log if it's a real auth error
        if (getErrorType(error) === 'auth') {
          console.warn('Token refresh failed:', error.message);
        }
      });
    }
    
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response interceptor - Handle errors intelligently
api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;
    const errorType = getErrorType(error);
    const errorData = error.response?.data;
    
    // Handle 401 errors - ONLY if it's an actual auth error, not a service error
    if (error.response?.status === 401 && !originalRequest._retry && !originalRequest._skipAuthRetry) {
      // Check if it's a TokenExpired or InvalidToken error
      const isTokenError = errorData?.error === 'TokenExpired' || 
                          errorData?.error === 'InvalidToken' ||
                          errorData?.message?.includes('Token expired') ||
                          errorData?.message?.includes('Invalid token');
      
      // Check if it's a service unavailable error masquerading as 401
      const errorMessage = errorData?.message || '';
      const isServiceError = errorMessage.includes('Service Unavailable') || 
                           errorMessage.includes('microservice') ||
                           errorMessage.includes('temporairement') ||
                           errorMessage.includes('timeout') ||
                           errorMessage.includes('ECONNREFUSED');
      
      if (isTokenError) {
        // Token is expired or invalid - clear auth and redirect to login
        console.warn('Token expired or invalid, redirecting to login...');
        localStorage.removeItem('accessToken');
        localStorage.removeItem('user');
        localStorage.removeItem('tokenExpiry');
        
        if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
          window.location.href = '/login';
        }
        return Promise.reject(error);
      }
      
      if (!isServiceError) {
        // This is a real auth error (not token related, maybe permissions)
        originalRequest._retry = true;
        
        // Try to refresh token once
        try {
          const token = await refreshToken();
          if (token) {
            originalRequest.headers.Authorization = `Bearer ${token}`;
            return api(originalRequest);
          }
        } catch (refreshError) {
          // Refresh failed, clear auth and redirect
          console.warn('Token refresh failed, redirecting to login...');
          localStorage.removeItem('accessToken');
          localStorage.removeItem('user');
          localStorage.removeItem('tokenExpiry');
          
          if (!window.location.pathname.includes('/login') && !window.location.pathname.includes('/register')) {
            window.location.href = '/login';
          }
          return Promise.reject(error);
        }
      } else {
        // Service error - mark to skip auth retry
        originalRequest._skipAuthRetry = true;
      }
    }
    
    // Retry on retryable errors (but not service unavailable errors)
    if (isRetryableError(error) && originalRequest && !originalRequest._retryCount && errorType !== 'service') {
      originalRequest._retryCount = originalRequest._retryCount || 0;
      originalRequest._retryCount++;
      
      if (originalRequest._retryCount <= MAX_RETRIES) {
        return retryRequest(originalRequest, originalRequest._retryCount - 1);
      }
    }
    
    // Log error for debugging with error type
    console.error('API Error:', {
      url: originalRequest?.url,
      method: originalRequest?.method,
      status: error.response?.status,
      errorType,
      message: error.message,
      retryCount: originalRequest?._retryCount,
      isServiceError: errorType === 'service'
    });
    
    // Add error type to error object for components to use
    error.errorType = errorType;
    
    return Promise.reject(error);
  }
);

export default api;
export { buildQueryParams };
