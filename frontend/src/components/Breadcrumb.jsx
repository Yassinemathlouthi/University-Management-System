import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { ChevronRight, Home } from 'lucide-react';

const Breadcrumb = ({ items }) => {
  const navigate = useNavigate();
  const location = useLocation();

  // Auto-generate breadcrumbs if items not provided
  const breadcrumbItems = items || generateBreadcrumbs(location.pathname);

  return (
    <nav className="flex items-center space-x-2 text-sm text-gray-600 mb-4">
      <button
        onClick={() => navigate('/')}
        className="flex items-center hover:text-blue-600 transition"
      >
        <Home className="w-4 h-4" />
      </button>
      
      {breadcrumbItems.map((item, index) => (
        <React.Fragment key={index}>
          <ChevronRight className="w-4 h-4 text-gray-400" />
          {index === breadcrumbItems.length - 1 ? (
            <span className="font-medium text-gray-900">{item.label}</span>
          ) : (
            <button
              onClick={() => navigate(item.path)}
              className="hover:text-blue-600 transition"
            >
              {item.label}
            </button>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
};

const generateBreadcrumbs = (pathname) => {
  const paths = pathname.split('/').filter(Boolean);
  const breadcrumbs = [];

  const routeNames = {
    teacher: 'Enseignant',
    sessions: 'Mes Séances',
    groups: 'Mes Groupes',
    attendance: 'Présences',
    schedule: 'Emploi du Temps',
    courses: 'Mes Cours',
    grades: 'Notes',
    exams: 'Examens',
    students: 'Étudiants',
    admin: 'Administration',
    utilisateurs: 'Utilisateurs',
    specialites: 'Spécialités',
    departements: 'Départements',
    matieres: 'Matières',
    salles: 'Salles',
    groupes: 'Groupes'
  };

  let currentPath = '';
  paths.forEach((path, index) => {
    currentPath += `/${path}`;
    
    // Skip UUIDs
    if (path.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)) {
      return;
    }

    breadcrumbs.push({
      label: routeNames[path] || path.charAt(0).toUpperCase() + path.slice(1),
      path: currentPath
    });
  });

  return breadcrumbs;
};

export default Breadcrumb;
