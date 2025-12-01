import React, { useState, useEffect } from 'react';
import { 
  PlusCircle, Search, Filter, Clock, AlertCircle, 
  CheckCircle, XCircle, Calendar, User, Tag, Sparkles,
  TrendingUp, Activity, Zap, RefreshCw
} from 'lucide-react';
import toast, { Toaster } from 'react-hot-toast';

const AdminTaskManagementModern = () => {
  const [tasks, setTasks] = useState([]);
  const [staff, setStaff] = useState([]);
  const [statistics, setStatistics] = useState({
    total: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    cancelled: 0,
    urgent: 0,
    overdue: 0
  });
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    status: '',
    priority: '',
    category: '',
    assignedTo: '',
    search: ''
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTask, setNewTask] = useState({
    title: '',
    description: '',
    assignedTo: '',
    priority: 'medium',
    category: 'administrative',
    dueDate: ''
  });
  const [staffLoading, setStaffLoading] = useState(false);

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

  const priorityConfig = {
    low: { color: 'from-blue-400 to-blue-600', bg: 'bg-blue-50', text: 'text-blue-700', icon: Activity },
    medium: { color: 'from-yellow-400 to-yellow-600', bg: 'bg-yellow-50', text: 'text-yellow-700', icon: Clock },
    high: { color: 'from-orange-400 to-orange-600', bg: 'bg-orange-50', text: 'text-orange-700', icon: TrendingUp },
    urgent: { color: 'from-red-400 to-red-600', bg: 'bg-red-50', text: 'text-red-700', icon: Zap }
  };

  const statusConfig = {
    pending: { color: 'bg-gray-500', text: 'En Attente', icon: Clock },
    in_progress: { color: 'bg-blue-500', text: 'En Cours', icon: Activity },
    completed: { color: 'bg-green-500', text: 'Complétée', icon: CheckCircle },
    cancelled: { color: 'bg-red-500', text: 'Annulée', icon: XCircle }
  };

  useEffect(() => {
    fetchTasks();
    fetchStaff();
  }, [filters, currentPage]);

  const fetchTasks = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      const queryParams = new URLSearchParams({
        page: currentPage,
        limit: 20,
        ...(filters.status && { status: filters.status }),
        ...(filters.priority && { priority: filters.priority }),
        ...(filters.category && { category: filters.category }),
        ...(filters.assignedTo && { userId: filters.assignedTo })
      });

      const response = await fetch(`${API_BASE_URL}/api/tasks?${queryParams}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) throw new Error('Failed to fetch tasks');

      const data = await response.json();
      setTasks(data.tasks || []);
      setStatistics(data.statistics || statistics);
      setTotalPages(data.totalPages || 1);
    } catch (err) {
      toast.error('Erreur lors du chargement des tâches');
    } finally {
      setLoading(false);
    }
  };

  const fetchStaff = async () => {
    try {
      setStaffLoading(true);
      const token = localStorage.getItem('accessToken');
      const response = await fetch(`${API_BASE_URL}/api/users/staff`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      if (!response.ok) throw new Error('Failed to fetch staff');

      const data = await response.json();
      setStaff(data.staff || []);
    } catch (err) {
      toast.error('Impossible de charger le personnel');
    } finally {
      setStaffLoading(false);
    }
  };

  const handleCreateTask = async (e) => {
    e.preventDefault();
    
    if (!newTask.title || !newTask.assignedTo) {
      toast.error('Le titre et l\'assignation sont requis');
      return;
    }

    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(`${API_BASE_URL}/api/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(newTask)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to create task');
      }

      const assignedStaff = staff.find(s => s.user_id === newTask.assignedTo);
      toast.success(`✅ Tâche créée et assignée à ${assignedStaff?.full_name || 'le personnel'}`);
      setShowCreateModal(false);
      setNewTask({
        title: '',
        description: '',
        assignedTo: '',
        priority: 'medium',
        category: 'administrative',
        dueDate: ''
      });
      fetchTasks();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const StatCard = ({ icon: Icon, label, value, gradient, delay }) => (
    <div 
      className="group relative bg-white rounded-2xl shadow-lg overflow-hidden transform transition-all duration-300 hover:scale-105 hover:shadow-2xl"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${gradient} opacity-0 group-hover:opacity-10 transition-opacity duration-300`}></div>
      <div className="relative p-6">
        <div className="flex items-center justify-between mb-4">
          <div className={`p-3 rounded-xl bg-gradient-to-br ${gradient} transform transition-transform duration-300 group-hover:scale-110 group-hover:rotate-3`}>
            <Icon className="w-6 h-6 text-white" />
          </div>
          <div className="text-right">
            <p className="text-3xl font-bold text-gray-800 animate-pulse">{value}</p>
          </div>
        </div>
        <p className="text-sm font-medium text-gray-600">{label}</p>
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-gradient-to-r ${gradient} transform scale-x-0 group-hover:scale-x-100 transition-transform duration-300"></div>
      </div>
    </div>
  );

  const TaskCard = ({ task }) => {
    const PriorityIcon = priorityConfig[task.priority]?.icon || Activity;
    const StatusInfo = statusConfig[task.status];
    
    return (
      <div className="group bg-white rounded-xl shadow-md hover:shadow-2xl transition-all duration-300 overflow-hidden border border-gray-100 hover:border-blue-300 transform hover:-translate-y-1">
        <div className="p-6">
          <div className="flex items-start justify-between mb-3">
            <div className="flex-1">
              <h3 className="text-lg font-bold text-gray-800 mb-1 group-hover:text-blue-600 transition-colors">
                {task.title}
              </h3>
              {task.description && (
                <p className="text-sm text-gray-600 line-clamp-2">{task.description}</p>
              )}
            </div>
            <div className={`p-2 rounded-lg ${priorityConfig[task.priority]?.bg} ml-3`}>
              <PriorityIcon className={`w-5 h-5 ${priorityConfig[task.priority]?.text}`} />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mb-4">
            <span className={`inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold text-white ${StatusInfo?.color}`}>
              <StatusInfo.icon className="w-3 h-3 mr-1" />
              {StatusInfo?.text}
            </span>
            <span className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-purple-100 text-purple-700">
              {task.category === 'administrative' ? '📋 Administrative' :
               task.category === 'technical' ? '⚙️ Technique' :
               task.category === 'maintenance' ? '🔧 Maintenance' :
               task.category === 'event' ? '🎉 Événement' : '📌 Autre'}
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center text-gray-600">
              <User className="w-4 h-4 mr-1" />
              <span className="font-medium">{task.assigned_to_name || 'N/A'}</span>
            </div>
            <div className={`flex items-center ${task.is_overdue ? 'text-red-600' : 'text-gray-600'}`}>
              <Calendar className="w-4 h-4 mr-1" />
              <span>{task.due_date ? new Date(task.due_date).toLocaleDateString('fr-FR') : 'N/A'}</span>
            </div>
          </div>

          {task.is_overdue && (
            <div className="mt-3 flex items-center px-3 py-2 bg-red-50 rounded-lg">
              <AlertCircle className="w-4 h-4 text-red-600 mr-2" />
              <span className="text-xs font-semibold text-red-600">En Retard</span>
            </div>
          )}
        </div>
        <div className="h-1 bg-gradient-to-r from-blue-400 via-purple-400 to-pink-400 transform scale-x-0 group-hover:scale-x-100 transition-transform duration-300"></div>
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50 to-purple-50 py-8 px-4">
      <Toaster position="top-right" />
      
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8 animate-fade-in">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <h1 className="text-4xl font-bold bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent mb-2">
                Gestion des Tâches
              </h1>
              <p className="text-gray-600 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-yellow-500" />
                Gérez efficacement les tâches du personnel
              </p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center justify-center gap-2 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl hover:from-blue-700 hover:to-purple-700 shadow-lg hover:shadow-xl transform hover:scale-105 transition-all duration-300 font-semibold"
            >
              <PlusCircle className="w-5 h-5" />
              Créer une Tâche
            </button>
          </div>
        </div>

        {/* Statistics Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
          <StatCard icon={Tag} label="Total des Tâches" value={statistics.total} gradient="from-blue-500 to-blue-700" delay={0} />
          <StatCard icon={Clock} label="En Attente" value={statistics.pending} gradient="from-gray-500 to-gray-700" delay={100} />
          <StatCard icon={Activity} label="En Cours" value={statistics.in_progress} gradient="from-yellow-500 to-yellow-700" delay={200} />
          <StatCard icon={Zap} label="Urgentes" value={statistics.urgent} gradient="from-red-500 to-red-700" delay={300} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <StatCard icon={CheckCircle} label="Complétées" value={statistics.completed} gradient="from-green-500 to-green-700" delay={400} />
          <StatCard icon={XCircle} label="Annulées" value={statistics.cancelled} gradient="from-red-500 to-red-700" delay={500} />
          <StatCard icon={AlertCircle} label="En Retard" value={statistics.overdue} gradient="from-orange-500 to-orange-700" delay={600} />
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl shadow-lg p-6 mb-8">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-gradient-to-br from-purple-500 to-pink-500 rounded-lg">
              <Filter className="w-5 h-5 text-white" />
            </div>
            <h2 className="text-xl font-bold text-gray-800">Filtres</h2>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <select
              value={filters.status}
              onChange={(e) => setFilters({ ...filters, status: e.target.value })}
              className="px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
            >
              <option value="">Tous les Statuts</option>
              <option value="pending">En Attente</option>
              <option value="in_progress">En Cours</option>
              <option value="completed">Complétée</option>
              <option value="cancelled">Annulée</option>
            </select>

            <select
              value={filters.priority}
              onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
              className="px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
            >
              <option value="">Toutes les Priorités</option>
              <option value="low">Basse</option>
              <option value="medium">Moyenne</option>
              <option value="high">Haute</option>
              <option value="urgent">Urgente</option>
            </select>

            <select
              value={filters.category}
              onChange={(e) => setFilters({ ...filters, category: e.target.value })}
              className="px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
            >
              <option value="">Toutes les Catégories</option>
              <option value="administrative">Administrative</option>
              <option value="technical">Technique</option>
              <option value="maintenance">Maintenance</option>
              <option value="event">Événement</option>
              <option value="other">Autre</option>
            </select>

            <select
              value={filters.assignedTo}
              onChange={(e) => setFilters({ ...filters, assignedTo: e.target.value })}
              className="px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
            >
              <option value="">Tout le Personnel</option>
              {staff.map(member => (
                <option key={member.user_id} value={member.user_id}>
                  {member.full_name}
                </option>
              ))}
            </select>

            <button
              onClick={() => {
                setFilters({ status: '', priority: '', category: '', assignedTo: '', search: '' });
                setCurrentPage(1);
              }}
              className="flex items-center justify-center gap-2 px-4 py-3 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition-all font-medium"
            >
              <RefreshCw className="w-4 h-4" />
              Réinitialiser
            </button>
          </div>
        </div>

        {/* Tasks Grid */}
        {loading ? (
          <div className="flex items-center justify-center py-20">
            <div className="relative">
              <div className="w-20 h-20 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin"></div>
              <Sparkles className="w-8 h-8 text-blue-600 absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2" />
            </div>
          </div>
        ) : tasks.length === 0 ? (
          <div className="bg-white rounded-2xl shadow-lg p-12 text-center">
            <div className="w-20 h-20 bg-gradient-to-br from-gray-200 to-gray-300 rounded-full mx-auto mb-4 flex items-center justify-center">
              <Tag className="w-10 h-10 text-gray-500" />
            </div>
            <h3 className="text-xl font-bold text-gray-800 mb-2">Aucune tâche trouvée</h3>
            <p className="text-gray-600">Créez votre première tâche pour commencer</p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mb-8">
              {tasks.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-4">
                <button
                  onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                  disabled={currentPage === 1}
                  className="px-6 py-3 bg-white border-2 border-gray-200 rounded-xl hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium"
                >
                  Précédent
                </button>
                <span className="px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl font-bold shadow-lg">
                  {currentPage} / {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                  disabled={currentPage === totalPages}
                  className="px-6 py-3 bg-white border-2 border-gray-200 rounded-xl hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium"
                >
                  Suivant
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Create Task Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 backdrop-blur-sm flex items-center justify-center z-50 p-4 animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto transform transition-all duration-300 scale-100">
            <div className="sticky top-0 bg-gradient-to-r from-blue-600 to-purple-600 text-white p-6 rounded-t-3xl">
              <h2 className="text-2xl font-bold flex items-center gap-3">
                <Sparkles className="w-7 h-7" />
                Créer une Nouvelle Tâche
              </h2>
            </div>
            
            <form onSubmit={handleCreateTask} className="p-8">
              <div className="space-y-6">
                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    Titre *
                  </label>
                  <input
                    type="text"
                    value={newTask.title}
                    onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
                    required
                    placeholder="Ex: Préparer la salle de conférence"
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    Description
                  </label>
                  <textarea
                    value={newTask.description}
                    onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all resize-none"
                    rows="4"
                    placeholder="Décrivez les détails de la tâche..."
                  />
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    Assigner à *
                  </label>
                  <select
                    value={newTask.assignedTo}
                    onChange={(e) => setNewTask({ ...newTask, assignedTo: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
                    required
                    disabled={staffLoading}
                  >
                    <option value="">
                      {staffLoading ? 'Chargement du personnel...' : 'Sélectionner un membre du personnel'}
                    </option>
                    {staff.map(member => (
                      <option key={member.user_id} value={member.user_id}>
                        {member.full_name} - {member.email}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-6">
                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">
                      Priorité
                    </label>
                    <select
                      value={newTask.priority}
                      onChange={(e) => setNewTask({ ...newTask, priority: e.target.value })}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
                    >
                      <option value="low">🔵 Basse</option>
                      <option value="medium">🟡 Moyenne</option>
                      <option value="high">🟠 Haute</option>
                      <option value="urgent">🔴 Urgente</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-bold text-gray-700 mb-2">
                      Catégorie
                    </label>
                    <select
                      value={newTask.category}
                      onChange={(e) => setNewTask({ ...newTask, category: e.target.value })}
                      className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
                    >
                      <option value="administrative">📋 Administrative</option>
                      <option value="technical">⚙️ Technique</option>
                      <option value="maintenance">🔧 Maintenance</option>
                      <option value="event">🎉 Événement</option>
                      <option value="other">📌 Autre</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-sm font-bold text-gray-700 mb-2">
                    Date d'Échéance
                  </label>
                  <input
                    type="date"
                    value={newTask.dueDate}
                    onChange={(e) => setNewTask({ ...newTask, dueDate: e.target.value })}
                    className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:border-blue-500 focus:ring-2 focus:ring-blue-200 transition-all"
                    min={new Date().toISOString().split('T')[0]}
                  />
                </div>
              </div>

              <div className="flex gap-4 mt-8">
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateModal(false);
                    setNewTask({
                      title: '',
                      description: '',
                      assignedTo: '',
                      priority: 'medium',
                      category: 'administrative',
                      dueDate: ''
                    });
                  }}
                  className="flex-1 px-6 py-3 border-2 border-gray-200 rounded-xl hover:bg-gray-50 transition-all font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-purple-600 text-white rounded-xl hover:from-blue-700 hover:to-purple-700 shadow-lg hover:shadow-xl transform hover:scale-105 transition-all font-semibold"
                >
                  Créer la Tâche
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx>{`
        @keyframes fade-in {
          from {
            opacity: 0;
            transform: translateY(-10px);
          }
          to {
            opacity: 1;
            transform: translateY(0);
          }
        }
        .animate-fade-in {
          animation: fade-in 0.5s ease-out;
        }
      `}</style>
    </div>
  );
};

export default AdminTaskManagementModern;
