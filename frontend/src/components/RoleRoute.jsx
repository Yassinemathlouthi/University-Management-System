import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';

/**
 * RoleRoute - Component for role-based route protection
 * @param {Array} allowedRoles - Array of allowed roles (e.g., ['admin', 'staff'])
 */
const RoleRoute = ({ allowedRoles }) => {
  const { user, loading } = useAuth();

  // Show loading spinner while checking auth
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600"></div>
      </div>
    );
  }

  // Check if user has any of the allowed roles
  const userRoles = user?.roles ? user.roles.map(r => r.code || r) : [];
  const hasAllowedRole = userRoles.some(role => allowedRoles.includes(role));

  // Redirect to access denied if user doesn't have the required role
  if (!hasAllowedRole) {
    return <Navigate to="/access-denied" replace />;
  }

  // Render child routes
  return <Outlet />;
};

export default RoleRoute;

