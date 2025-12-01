import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Navigate, Link, useLocation } from 'react-router-dom';
import { getStoredUser } from '../lib/auth';
import StudentDashboard from './StudentDashboard';
import TeacherDashboard from './TeacherDashboard';
import StaffDashboard from './StaffDashboard';
import ErrorBoundary from '../components/ErrorBoundary';
import { Building2, GraduationCap, BookOpen, Users, DoorOpen, TrendingUp, Award, Calendar, AlertCircle } from 'lucide-react';
import dashboardService from '../services/dashboardService';

const Dashboard = () => {
  const { user: contextUser, loading } = useAuth();
  const location = useLocation();
  // Get the role context from navigation state (set during login)
  const roleContext = location.state?.roleContext;
  
  // Use contextUser if available, otherwise check localStorage as fallback
  const user = contextUser || getStoredUser();

  // Show loading while user data is being fetched (only if no user in localStorage)
  if (loading && !user) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  // If no user after loading completes, redirect to login
  if (!loading && !user) {
    return <Navigate to="/login" replace />;
  }

  // If user is not available yet, wait a bit more (user might be loading from localStorage)
  if (!user) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  // Check user roles and route to appropriate dashboard
  const userRoles = user.roles ? user.roles.map(r => r.code || r) : [];
  
  // PRIORITY 1: If user selected a specific role during login, use that role
  if (roleContext && userRoles.includes(roleContext)) {
    console.log('Dashboard: Using selected role context:', roleContext);
    
    if (roleContext === 'student') {
      return <StudentDashboard />;
    }
    
    if (roleContext === 'teacher') {
      return <TeacherDashboard />;
    }
    
    if (roleContext === 'staff') {
      return <StaffDashboard />;
    }
    
    if (roleContext === 'admin') {
      return (
        <ErrorBoundary message="Une erreur est survenue lors du chargement du tableau de bord administrateur.">
          <AdminDashboard />
        </ErrorBoundary>
      );
    }
  }
  
  // PRIORITY 2: Default role-based routing (prioritize admin over others)
  console.log('Dashboard: No role context, using default priority. User roles:', userRoles);
  
  // Check for admin FIRST (highest priority)
  if (userRoles.includes('admin')) {
    return (
      <ErrorBoundary message="Une erreur est survenue lors du chargement du tableau de bord administrateur.">
        <AdminDashboard />
      </ErrorBoundary>
    );
  }
  
  if (userRoles.includes('teacher')) {
    return <TeacherDashboard />;
  }
  
  if (userRoles.includes('student')) {
    return <StudentDashboard />;
  }

  if (userRoles.includes('staff')) {
    return <StaffDashboard />;
  }

  // Fallback - should not reach here
  return <Navigate to="/access-denied" replace />;
};

// Admin Dashboard Component
const AdminDashboard = () => {
  const { user } = useAuth();
  const [adminStats, setAdminStats] = useState({
    departements: null,
    specialites: null,
    matieres: null,
    groupes: null,
    salles: null
  });
  const [sectionErrors, setSectionErrors] = useState({});
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchAdminStats();
    
    // Auto-refresh every 30 seconds
    const interval = setInterval(() => {
      fetchAdminStats();
    }, 30000);
    
    return () => clearInterval(interval);
  }, []);

  const fetchAdminStats = async () => {
    setIsLoading(true);
    setError(null);
    setSectionErrors({});
    
    try {
      const { counts, failures, failedCount, totalRequests } = await dashboardService.fetchAdminOverview();

      setAdminStats(prev => {
        const next = { ...prev };
        Object.entries(counts).forEach(([key, value]) => {
          if (typeof value === 'number' && Number.isFinite(value)) {
            next[key] = value;
          }
        });
        return next;
      });

      setSectionErrors(failures);

      if (failedCount === totalRequests) {
        setError('Impossible de charger les statistiques. Vérifiez les microservices référentiels et réessayez.');
      } else if (failedCount > 0) {
        const sections = Object.keys(failures).join(', ');
        setError(`Certaines statistiques sont indisponibles (${failedCount}/${totalRequests}) : ${sections}.`);
      } else {
        setError(null);
      }
    } catch (err) {
      console.error('Error fetching admin stats:', err);
      setError('Erreur lors du chargement des statistiques. Réessayez.');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  const stats = [
    { 
      key: 'departements',
      title: 'Départements', 
      value: adminStats.departements !== null ? adminStats.departements.toString() : '...', 
      icon: Building2, 
      color: 'from-[#005B9A] to-[#0077B6]',
      link: '/departements'
    },
    { 
      key: 'specialites',
      title: 'Spécialités', 
      value: adminStats.specialites !== null ? adminStats.specialites.toString() : '...', 
      icon: GraduationCap, 
      color: 'from-[#00B8D4] to-[#00ACC1]',
      link: '/specialites'
    },
    { 
      key: 'matieres',
      title: 'Matières', 
      value: adminStats.matieres !== null ? adminStats.matieres.toString() : '...', 
      icon: BookOpen, 
      color: 'from-purple-500 to-purple-600',
      link: '/matieres'
    },
    { 
      key: 'groupes',
      title: 'Groupes', 
      value: adminStats.groupes !== null ? adminStats.groupes.toString() : '...', 
      icon: Users, 
      color: 'from-orange-500 to-orange-600',
      link: '/groupes'
    },
    { 
      key: 'salles',
      title: 'Salles', 
      value: adminStats.salles !== null ? adminStats.salles.toString() : '...', 
      icon: DoorOpen, 
      color: 'from-red-500 to-red-600',
      link: '/salles'
    },
  ];

  const quickActions = [
    { name: 'Gérer Départements', icon: Building2, link: '/departements', color: 'bg-[#005B9A]' },
    { name: 'Gérer Spécialités', icon: GraduationCap, link: '/specialites', color: 'bg-[#00B8D4]' },
    { name: 'Gérer Matières', icon: BookOpen, link: '/matieres', color: 'bg-purple-500' },
    { name: 'Gérer Groupes', icon: Users, link: '/groupes', color: 'bg-orange-500' },
    { name: 'Gérer Salles', icon: DoorOpen, link: '/salles', color: 'bg-red-500' },
    { name: 'Gérer Utilisateurs', icon: Users, link: '/admin/users', color: 'bg-green-500' },
  ];

  return (
    <div className="space-y-8">
      {/* Welcome Header */}
      <div className="bg-gradient-to-r from-[#005B9A] via-[#00B8D4] to-[#0077B6] rounded-2xl p-8 text-white shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-2">
              Bienvenue, {user?.firstName || 'Administrateur'} ! 🔧
            </h1>
            <p className="text-white/90 text-lg">
              Institut Supérieur des Études Technologiques de Tozeur
            </p>
            <div className="flex items-center gap-4 mt-4">
              <div className="flex items-center gap-2 bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full">
                <Award className="w-5 h-5" />
                <span className="font-semibold">Administrateur</span>
              </div>
              <div className="flex items-center gap-2 bg-white/20 backdrop-blur-sm px-4 py-2 rounded-full">
                <Calendar className="w-5 h-5" />
                <span>{new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}</span>
              </div>
            </div>
          </div>
          <div className="hidden lg:block">
            <div className="w-32 h-32 bg-white/10 backdrop-blur-lg rounded-full flex items-center justify-center">
              <GraduationCap className="w-16 h-16" />
            </div>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchAdminStats}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors"
            >
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Statistics Cards */}
      <div>
        <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
          <TrendingUp className="w-6 h-6 text-[#005B9A]" />
          Statistiques du Référentiel
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
          {stats.map((stat, index) => {
            const Icon = stat.icon;
            return (
              <Link
                key={index}
                to={stat.link}
                className="group bg-white rounded-xl shadow-lg hover:shadow-2xl transition-all duration-300 p-6 border border-gray-100 hover:scale-105"
              >
                <div className="flex flex-col items-center text-center">
                  <div className={`w-16 h-16 bg-gradient-to-br ${stat.color} rounded-2xl flex items-center justify-center mb-4 shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                    <Icon className="w-8 h-8 text-white" />
                  </div>
                  <h3 className="text-3xl font-bold text-gray-800 mb-1">{stat.value}</h3>
                  <p className="text-sm text-gray-600 font-medium">{stat.title}</p>
                  {sectionErrors[stat.key] && (
                    <p className="mt-3 text-xs text-yellow-700 bg-yellow-50 border-l-4 border-yellow-400 px-2 py-1 rounded w-full">
                      {sectionErrors[stat.key]}
                    </p>
                  )}
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Quick Actions */}
      <div>
        <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
          <Award className="w-6 h-6 text-[#005B9A]" />
          Actions Rapides
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {quickActions.map((action, index) => {
            const Icon = action.icon;
            return (
              <Link
                key={index}
                to={action.link}
                className="group bg-white rounded-xl shadow-lg hover:shadow-2xl transition-all duration-300 p-6 border border-gray-100 hover:scale-105"
              >
                <div className="flex items-center gap-4">
                  <div className={`w-14 h-14 ${action.color} rounded-xl flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform duration-300`}>
                    <Icon className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-800 group-hover:text-[#005B9A] transition-colors">
                      {action.name}
                    </h3>
                    <p className="text-sm text-gray-500">Cliquez pour gérer</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Info Section */}
      <div className="bg-gradient-to-r from-[#FFD100] to-[#FFC107] rounded-2xl p-6 shadow-lg">
        <div className="flex items-center gap-4">
          <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center">
            <span className="text-2xl">ℹ️</span>
          </div>
          <div>
            <h3 className="text-xl font-bold text-gray-800">Système de Gestion Universitaire</h3>
            <p className="text-gray-700">
              Gérez l'ensemble du référentiel académique de l'ISET Tozeur depuis cette interface
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
