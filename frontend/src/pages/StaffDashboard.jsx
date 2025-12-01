import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { Briefcase, Building2, DoorOpen, Users, Calendar, FileText, AlertCircle, RefreshCw, BookOpen, GraduationCap } from 'lucide-react';
import dashboardService from '../services/dashboardService';

const StaffDashboard = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sectionErrors, setSectionErrors] = useState({});
  const [departements, setDepartements] = useState([]);
  const [salles, setSalles] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [activities, setActivities] = useState([]);
  const [specialties, setSpecialties] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [groups, setGroups] = useState([]);

  const fetchStaffData = async () => {
    if (!user?.id) return;

    setLoading(true);
    setError(null);
    setSectionErrors({});

    try {
      const { data, failures, failedCount, totalRequests } = await dashboardService.fetchStaffOverview(user.id);

      if (data.departements) {
        setDepartements(data.departements);
      }

      if (data.salles) {
        setSalles(data.salles);
      }

      if (data.tasks) {
        setTasks(data.tasks);
      }

      if (data.activities) {
        setActivities(data.activities);
      }

      // Fetch additional data counts using the same method as admin dashboard
      try {
        const { specialiteService, matiereService, groupeService } = await import('../services/referentielService');
        
        const getCountFromResponse = (response) => {
          if (!response) return 0;
          const headers = response.headers || {};
          const totalHeader = headers['x-total-count'] ?? headers['X-Total-Count'];
          const parsedTotal = Number(totalHeader);
          if (Number.isFinite(parsedTotal)) {
            return parsedTotal;
          }
          if (Array.isArray(response.data)) {
            return response.data.length;
          }
          if (response.data && typeof response.data.total === 'number') {
            return response.data.total;
          }
          return 0;
        };
        
        const [specialtiesRes, subjectsRes, groupsRes] = await Promise.all([
          specialiteService.getAll({ page: 1, pageSize: 1 }).catch(() => null),
          matiereService.getAll({ page: 1, pageSize: 1 }).catch(() => null),
          groupeService.getAll({ page: 1, pageSize: 1 }).catch(() => null)
        ]);

        // Set counts instead of full arrays
        setSpecialties(Array(getCountFromResponse(specialtiesRes)).fill({}));
        setSubjects(Array(getCountFromResponse(subjectsRes)).fill({}));
        setGroups(Array(getCountFromResponse(groupsRes)).fill({}));
      } catch (err) {
        console.error('Error fetching additional data:', err);
      }

      setSectionErrors(failures);

      if (failedCount === totalRequests) {
        setError('Impossible de charger vos données. Vérifiez les services et réessayez.');
      } else if (failedCount > 0) {
        const sections = Object.keys(failures).join(', ');
        setError(`Certaines informations sont indisponibles (${failedCount}/${totalRequests}) : ${sections}.`);
      } else {
        setError(null);
      }
    } catch (err) {
      console.error('Error fetching staff data:', err);
      setError('Erreur lors du chargement des données. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user?.id) {
      fetchStaffData();
    }
  }, [user]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#FFD100]"></div>
      </div>
    );
  }

  return (
    <div>
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#FFD100] to-[#FFC107] rounded-2xl p-8 mb-8 text-gray-800 shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-2">Bienvenue, {user?.firstName}! 💼</h1>
            <p className="text-gray-700 text-lg">Personnel Administratif - ISET Tozeur</p>
            <div className="flex items-center gap-4 mt-4">
              <span className="px-4 py-2 bg-white/40 rounded-full text-sm backdrop-blur-sm font-semibold">
                💼 Personnel
              </span>
              <span className="px-4 py-2 bg-white/40 rounded-full text-sm backdrop-blur-sm font-semibold">
                📅 {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </span>
            </div>
          </div>
          <div className="w-32 h-32 bg-white/30 rounded-full flex items-center justify-center backdrop-blur-sm">
            <Briefcase size={64} className="text-gray-800" />
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchStaffData}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Statistics Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-4 mb-6">
        <div className="bg-white rounded-xl p-4 shadow-md hover:shadow-lg transition-all border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <Building2 size={24} className="text-blue-600" />
            <span className="text-2xl font-bold text-gray-800">{departements.length}</span>
          </div>
          <p className="text-sm text-gray-600">Départements</p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-md hover:shadow-lg transition-all border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <GraduationCap size={24} className="text-purple-600" />
            <span className="text-2xl font-bold text-gray-800">{specialties.length}</span>
          </div>
          <p className="text-sm text-gray-600">Spécialités</p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-md hover:shadow-lg transition-all border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <BookOpen size={24} className="text-green-600" />
            <span className="text-2xl font-bold text-gray-800">{subjects.length}</span>
          </div>
          <p className="text-sm text-gray-600">Matières</p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-md hover:shadow-lg transition-all border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <Users size={24} className="text-orange-600" />
            <span className="text-2xl font-bold text-gray-800">{groups.length}</span>
          </div>
          <p className="text-sm text-gray-600">Groupes</p>
        </div>

        <div className="bg-white rounded-xl p-4 shadow-md hover:shadow-lg transition-all border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <DoorOpen size={24} className="text-red-600" />
            <span className="text-2xl font-bold text-gray-800">{salles.length}</span>
          </div>
          <p className="text-sm text-gray-600">Salles</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Tasks */}
        <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
            <Calendar className="text-[#FFD100]" />
            Tâches du Jour
          </h2>
          {sectionErrors.tasks && (
            <div className="mb-4 text-sm text-yellow-700 bg-yellow-50 border-l-4 border-yellow-400 px-3 py-2 rounded">
              {sectionErrors.tasks}
            </div>
          )}
          <div className="space-y-4">
            {tasks.length > 0 ? (
              tasks.slice(0, 5).map((task, index) => (
                <div key={index} className="p-4 bg-gradient-to-r from-yellow-50 to-orange-50 rounded-xl border border-yellow-100 hover:shadow-md transition-all">
                  <div className="flex items-start justify-between mb-2">
                    <div className="flex-1">
                      <h3 className="font-bold text-gray-800 mb-1">{task.title}</h3>
                      <div className="flex items-center gap-3 text-sm">
                        <span className="text-gray-600">📅 {task.due_date ? new Date(task.due_date).toLocaleDateString('fr-FR') : 'Pas de date'}</span>
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                          task.priority === 'high' ? 'bg-red-100 text-red-700' :
                          task.priority === 'medium' ? 'bg-yellow-100 text-yellow-700' :
                          'bg-green-100 text-green-700'
                        }`}>
                          {task.priority === 'high' ? 'Haute' : task.priority === 'medium' ? 'Moyenne' : 'Basse'}
                        </span>
                      </div>
                    </div>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                      task.status === 'in_progress' ? 'bg-blue-100 text-blue-700' :
                      task.status === 'completed' ? 'bg-green-100 text-green-700' :
                      'bg-gray-100 text-gray-700'
                    }`}>
                      {task.status === 'in_progress' ? 'En cours' : task.status === 'completed' ? 'Terminé' : 'À faire'}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Calendar size={48} className="mx-auto mb-2 opacity-50" />
                <p>Aucune tâche assignée</p>
              </div>
            )}
          </div>
        </div>

        {/* Recent Activities */}
        <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
            <FileText className="text-purple-500" />
            Activités Récentes
          </h2>
          {sectionErrors.activities && (
            <div className="mb-4 text-sm text-yellow-700 bg-yellow-50 border-l-4 border-yellow-400 px-3 py-2 rounded">
              {sectionErrors.activities}
            </div>
          )}
          <div className="space-y-4">
            {activities.length > 0 ? (
              activities.slice(0, 5).map((activity, index) => (
                <div key={index} className="p-4 bg-gradient-to-r from-purple-50 to-pink-50 rounded-xl border border-purple-100 hover:shadow-md transition-all">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 bg-blue-100 text-blue-600">
                      📋
                    </div>
                    <div className="flex-1">
                      <h3 className="font-bold text-gray-800 mb-1">{activity.action}</h3>
                      <p className="text-sm text-gray-600">{activity.user_name || 'Système'}</p>
                      <p className="text-xs text-gray-500 mt-1">{new Date(activity.created_at).toLocaleString('fr-FR')}</p>
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-gray-500">
                <FileText size={48} className="mx-auto mb-2 opacity-50" />
                <p>Aucune activité récente</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Espace Personnel - Quick Access Buttons */}
      <div className="mt-6">
        <h2 className="text-2xl font-bold text-gray-800 mb-4">Espace Personnel</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <button 
            onClick={() => navigate('/staff/tasks')}
            className="p-6 bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all hover:-translate-y-1 border border-gray-100 text-left cursor-pointer"
          >
            <Calendar size={32} className="mb-3 text-[#005B9A]" />
            <h3 className="font-bold text-gray-800 text-xl">Mes Tâches</h3>
            <p className="text-sm text-gray-600 mt-2">Gérer et suivre vos tâches assignées</p>
          </button>

          <button 
            onClick={() => navigate('/admin/schedule')}
            className="p-6 bg-white rounded-2xl shadow-lg hover:shadow-2xl transition-all hover:-translate-y-1 border border-gray-100 text-left cursor-pointer"
          >
            <Calendar size={32} className="mb-3 text-[#FFD100]" />
            <h3 className="font-bold text-gray-800 text-xl">Gestion des Emplois du Temps</h3>
            <p className="text-sm text-gray-600 mt-2">Consulter et gérer les plannings</p>
          </button>
        </div>
      </div>
    </div>
  );
};

export default StaffDashboard;

