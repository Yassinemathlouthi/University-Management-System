import React from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Home, Building2, GraduationCap, BookOpen, Users, DoorOpen, LogOut, User, UserCog, Shield, Bell, CheckSquare, Award, MessageSquare, BarChart3, FileText, Calendar, FileCheck, Settings, ClipboardList, Briefcase, ListTodo, CalendarClock, CalendarDays, UserX, ClipboardCheck, CalendarX, FileQuestion } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';

const Sidebar = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  
  const navItems = [
    { name: 'Tableau de bord', path: '/', icon: Home },
    { name: 'Départements', path: '/departements', icon: Building2 },
    { name: 'Spécialités', path: '/specialites', icon: GraduationCap },
    { name: 'Matières', path: '/matieres', icon: BookOpen },
    { name: 'Groupes', path: '/groupes', icon: Users },
    { name: 'Salles', path: '/salles', icon: DoorOpen },
    { name: 'Gestion Emplois du Temps', path: '/admin/schedule', icon: CalendarClock },
  ];

  const studentItems = [
    { name: 'Ma Classe', path: '/my-class', icon: Users },
    { name: 'Mon Emploi du Temps', path: '/my-schedule', icon: Calendar },
    { name: 'Notifications', path: '/notifications', icon: Bell },
    { name: 'Mes Absences', path: '/absences', icon: CheckSquare },
    { name: 'Mes Notes', path: '/grades', icon: Award },
    { name: 'Messagerie', path: '/messaging', icon: MessageSquare },
    { name: 'Demande de Spécialité', path: '/specialty-request', icon: ClipboardList },
    { name: 'Candidature Master', path: '/apply-master', icon: GraduationCap },
  ];

  const teacherItems = [
    { name: 'Mes Cours', path: '/teacher/courses', icon: BookOpen },
    { name: 'Emploi du Temps', path: '/teacher/schedule', icon: Calendar },
    { name: 'Mes Séances', path: '/teacher/sessions', icon: CalendarDays },
    { name: 'Mes Groupes', path: '/teacher/groups', icon: Users },
    { name: 'Gestion Notes', path: '/teacher/grades', icon: Award },
    { name: 'Présences', path: '/teacher/attendance', icon: CheckSquare },
    { name: 'Demander une Absence', path: '/teacher/request-absence', icon: CalendarX },
    { name: 'Examens', path: '/teacher/exams', icon: FileText },
    { name: 'Gestion des Excuses', path: '/teacher/excuse-management', icon: FileQuestion },
    { name: 'Messagerie', path: '/messaging', icon: MessageSquare },
  ];

  const directorItems = [
    { name: 'Dashboard Directeur', path: '/director/dashboard', icon: BarChart3 },
    { name: 'Propositions', path: '/director/proposals', icon: FileText },
    { name: 'Emplois du Temps', path: '/director/schedules', icon: Calendar },
    { name: 'Admissions Master', path: '/director/admissions', icon: FileCheck },
  ];

  const adminItems = [
    { name: 'Gestion Utilisateurs', path: '/utilisateurs', icon: Users },
    { name: 'Utilisateurs (Ancien)', path: '/admin/users', icon: UserCog },
    { name: 'Rôles', path: '/admin/roles', icon: Shield },
    //{ name: 'Directeurs', path: '/admin/directors', icon: Users },
    { name: 'Demandes de Spécialité', path: '/admin/specialty-requests', icon: ClipboardList },
    { name: 'Gestion des Tâches', path: '/admin/task-management', icon: ListTodo },
    { name: 'Gestion Emplois du Temps', path: '/admin/schedule', icon: CalendarClock },
    { name: 'Absences Enseignants', path: '/admin/teacher-absences', icon: UserX },
    { name: 'Gestion Présences', path: '/admin/attendance-overview', icon: ClipboardCheck },
    { name: 'Messagerie', path: '/messaging', icon: MessageSquare },
    { name: 'Config Master', path: '/admin/master-settings', icon: Settings },
  ];

  const staffItems = [
    { name: 'Mes Tâches', path: '/staff/tasks', icon: Briefcase },
    { name: 'Gestion des Emplois du Temps', path: '/admin/schedule', icon: Calendar },
    { name: 'Messagerie', path: '/messaging', icon: MessageSquare },
  ];

  const userRoles = user?.roles ? user.roles.map(r => r.code || r) : [];
  const isAdmin = userRoles.includes('admin');
  const isStudent = userRoles.includes('student');
  const isTeacher = userRoles.includes('teacher');
  const isStaff = userRoles.includes('staff');
  const isDirector = userRoles.includes('director');
  
  // Only admin and staff can see referential management
  const canManageReferentiel = isAdmin || isStaff;

  const handleLogout = async () => {
    try {
      await signOut();
      toast.success('Déconnexion réussie');
      navigate('/login');
    } catch (error) {
      toast.error('Erreur lors de la déconnexion');
      console.error('Logout error:', error);
    }
  };

  return (
    <div className="w-64 bg-white shadow-lg min-h-screen flex flex-col">
      <div className="p-6">
        <h1 className="text-2xl font-bold text-primary-600">Référentiel</h1>
        <p className="text-sm text-gray-500">Académique</p>
      </div>
      
      <nav className="mt-6 flex-1">
        {/* Dashboard - visible to all */}
        <div className="mb-6">
          <NavLink
            to="/"
            className={({ isActive }) =>
              `flex items-center px-6 py-3 text-gray-700 hover:bg-primary-50 hover:text-primary-600 transition-colors ${
                isActive ? 'bg-primary-50 text-primary-600 border-r-4 border-primary-600' : ''
              }`
            }
          >
            <Home className="w-5 h-5 mr-3" />
            <span className="font-medium">Tableau de bord</span>
          </NavLink>
        </div>

        {/* Student features */}
        {isStudent && (
          <div className="mb-6">
            <div className="px-6 py-2 text-xs font-semibold text-blue-600 uppercase">Espace Étudiant</div>
            {studentItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-6 py-3 text-gray-700 hover:bg-blue-50 hover:text-blue-600 transition-colors ${
                    isActive ? 'bg-blue-50 text-blue-600 border-r-4 border-blue-600' : ''
                  }`
                }
              >
                <item.icon className="w-5 h-5 mr-3" />
                <span className="font-medium">{item.name}</span>
              </NavLink>
            ))}
          </div>
        )}

        {/* Teacher features */}
        {isTeacher && (
          <div className="mb-6">
            <div className="px-6 py-2 text-xs font-semibold text-green-600 uppercase">Espace Enseignant</div>
            {teacherItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-6 py-3 text-gray-700 hover:bg-green-50 hover:text-green-600 transition-colors ${
                    isActive ? 'bg-green-50 text-green-600 border-r-4 border-green-600' : ''
                  }`
                }
              >
                <item.icon className="w-5 h-5 mr-3" />
                <span className="font-medium">{item.name}</span>
              </NavLink>
            ))}
          </div>
        )}

        {/* Director features */}
        {isDirector && (
          <div className="mb-6">
            <div className="px-6 py-2 text-xs font-semibold text-purple-600 uppercase">Espace Directeur</div>
            {directorItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-6 py-3 text-gray-700 hover:bg-purple-50 hover:text-purple-600 transition-colors ${
                    isActive ? 'bg-purple-50 text-purple-600 border-r-4 border-purple-600' : ''
                  }`
                }
              >
                <item.icon className="w-5 h-5 mr-3" />
                <span className="font-medium">{item.name}</span>
              </NavLink>
            ))}
          </div>
        )}

        {/* Staff features */}
        {isStaff && !isAdmin && (
          <div className="mb-6">
            <div className="px-6 py-2 text-xs font-semibold text-orange-600 uppercase">Espace Personnel</div>
            {staffItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-6 py-3 text-gray-700 hover:bg-orange-50 hover:text-orange-600 transition-colors ${
                    isActive ? 'bg-orange-50 text-orange-600 border-r-4 border-orange-600' : ''
                  }`
                }
              >
                <item.icon className="w-5 h-5 mr-3" />
                <span className="font-medium">{item.name}</span>
              </NavLink>
            ))}
          </div>
        )}

        {/* Profile link */}
        <div className="mb-6">
          <div className="px-6 py-2 text-xs font-semibold text-gray-500 uppercase">Mon Compte</div>
          <NavLink
            to="/profil"
            className={({ isActive }) =>
              `flex items-center px-6 py-3 text-gray-700 hover:bg-primary-50 hover:text-primary-600 transition-colors ${
                isActive ? 'bg-primary-50 text-primary-600 border-r-4 border-primary-600' : ''
              }`
            }
          >
            <User className="w-5 h-5 mr-3" />
            <span className="font-medium">Mon Profil</span>
          </NavLink>
        </div>

        {/* Admin navigation */}
        {isAdmin && (
          <div>
            <div className="px-6 py-2 text-xs font-semibold text-red-500 uppercase">Administration</div>
            {adminItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `flex items-center px-6 py-3 text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors ${
                    isActive ? 'bg-red-50 text-red-600 border-r-4 border-red-600' : ''
                  }`
                }
              >
                <item.icon className="w-5 h-5 mr-3" />
                <span className="font-medium">{item.name}</span>
              </NavLink>
            ))}
          </div>
        )}
      </nav>

      {/* User section */}
      <div className="border-t border-gray-200 p-4">
        <div className="flex items-center gap-3 px-2 py-2 mb-2">
          <div className="w-10 h-10 bg-primary-100 rounded-full flex items-center justify-center">
            <User className="w-5 h-5 text-primary-600" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-gray-700 truncate">
              {user?.email || 'Utilisateur'}
            </p>
            <p className="text-xs text-gray-500">
              {isAdmin ? 'Admin' :
               isTeacher ? 'Enseignant' :
               isStaff ? 'Personnel' : 'Étudiant'}
            </p>
          </div>
        </div>
        
        {/* Profile link */}
        <NavLink
          to="/profil"
          className={({ isActive }) =>
            `flex items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg transition-colors mb-2 ${
              isActive ? 'bg-gray-100 text-gray-900' : ''
            }`
          }
        >
          <User className="w-4 h-4" />
          <span>Mon Profil</span>
        </NavLink>
        
        <button
          onClick={handleLogout}
          className="w-full flex items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
        >
          <LogOut className="w-4 h-4" />
          <span>Déconnexion</span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;

