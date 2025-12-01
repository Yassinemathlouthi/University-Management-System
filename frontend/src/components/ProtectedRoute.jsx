import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { isAuthenticated as checkAuth, getStoredUser } from '../lib/auth';

const ProtectedRoute = () => {
  const { loading, user, isAuthenticated: contextAuth } = useAuth();
  
  // PRIORITY: Check localStorage FIRST (most reliable after login)
  // This ensures we don't redirect to login if user just logged in
  const storedUser = getStoredUser();
  const hasToken = checkAuth(); // Check if token exists in localStorage
  const hasStoredUser = !!storedUser;
  
  // User is authenticated if ANY of these are true:
  // 1. Context says authenticated
  // 2. Token exists in localStorage
  // 3. User exists in context
  // 4. User exists in localStorage
  const hasAuth = contextAuth || hasToken || !!user || hasStoredUser;

  // DEBUG: Log auth state (remove in production)
  if (process.env.NODE_ENV === 'development') {
    console.log('ProtectedRoute - Auth check:', {
      loading,
      hasToken,
      hasStoredUser,
      hasContextUser: !!user,
      contextAuth,
      hasAuth,
      path: window.location.pathname
    });
  }

  // CRITICAL: If we have user data in localStorage with token, allow access immediately
  // This is essential for post-login redirect - don't wait for context to load
  if (hasStoredUser && hasToken) {
    if (process.env.NODE_ENV === 'development') {
      console.log('ProtectedRoute: Allowing access - user and token in localStorage');
    }
    return <Outlet />;
  }

  // Show loading spinner while checking auth (only if no user in localStorage)
  // If we have localStorage data, we already returned above
  if (loading && !hasStoredUser) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  // Redirect to login ONLY if:
  // 1. Not loading AND
  // 2. No authentication found (no token, no user in context, no user in localStorage)
  if (!loading && !hasAuth) {
    if (process.env.NODE_ENV === 'development') {
      console.log('ProtectedRoute: No auth found, redirecting to login');
    }
    return <Navigate to="/login" replace />;
  }

  // All authenticated users can access protected routes
  // Role-specific access control is handled in individual pages
  return <Outlet />;
};

export default ProtectedRoute;
