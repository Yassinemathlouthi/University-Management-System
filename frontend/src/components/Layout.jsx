import React from 'react';
import Sidebar from './Sidebar';
import NotificationBell from './NotificationBell';
import ErrorBoundary from './ErrorBoundary';
import { useAuth } from '../context/AuthProvider';

const Layout = ({ children }) => {
  const { user } = useAuth();

  return (
    <div className="flex min-h-screen bg-gray-50">
      <Sidebar />
      <div className="flex-1 flex flex-col">
        {/* Header with Notifications Bell - visible for all users */}
        <header className="bg-white shadow-sm px-8 py-4 flex items-center justify-end">
          <NotificationBell />
        </header>
        <main className="flex-1 p-8">
          <ErrorBoundary message="Une erreur est survenue lors du chargement de cette page. Les autres fonctionnalités restent disponibles.">
            {children}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default Layout;

