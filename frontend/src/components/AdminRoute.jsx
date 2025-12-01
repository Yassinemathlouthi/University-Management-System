import React from 'react';
import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';

const AdminRoute = () => {
  const { user, loading } = useAuth();

  // Show loading spinner while checking auth
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  // Check if user has admin role
  const userRoles = user?.roles ? user.roles.map(r => r.code || r) : [];
  if (!userRoles.includes('admin')) {
    return <Navigate to="/" replace />;
  }

  // Render admin content
  return <Outlet />;
};

export default AdminRoute;

