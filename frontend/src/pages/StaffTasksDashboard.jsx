import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { 
  Clock, AlertCircle, CheckCircle, Calendar, 
  User, Tag, FileText, Filter 
} from 'lucide-react';

const StaffTasksDashboard = () => {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [statistics, setStatistics] = useState({
    total: 0,
    pending: 0,
    in_progress: 0,
    completed: 0,
    urgent: 0,
    overdue: 0
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  
  // Filter states
  const [filters, setFilters] = useState({
    status: '',
    priority: ''
  });
  
  // Selected task for status update
  const [selectedTask, setSelectedTask] = useState(null);
  const [showUpdateModal, setShowUpdateModal] = useState(false);
  const [updateData, setUpdateData] = useState({
    status: '',
    notes: ''
  });

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

  // Priority colors
  const priorityColors = {
    low: 'bg-blue-100 text-blue-800',
    medium: 'bg-yellow-100 text-yellow-800',
    high: 'bg-orange-100 text-orange-800',
    urgent: 'bg-red-100 text-red-800'
  };

  // Status colors
  const statusColors = {
    pending: 'bg-gray-100 text-gray-800',
    in_progress: 'bg-blue-100 text-blue-800',
    completed: 'bg-green-100 text-green-800'
  };

  useEffect(() => {
    if (user?.id) {
      fetchMyTasks();
    }
  }, [filters, user]);

  const fetchMyTasks = async () => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      const queryParams = new URLSearchParams({
        userId: user.id,
        ...(filters.status && { status: filters.status }),
        ...(filters.priority && { priority: filters.priority })
      });

      const response = await fetch(`${API_BASE_URL}/api/tasks?${queryParams}`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (!response.ok) throw new Error('Failed to fetch tasks');

      const data = await response.json();
      console.log('[StaffTasks] Loaded tasks:', data.tasks?.length || 0);
      setTasks(data.tasks || []);
      setStatistics(data.statistics || statistics);
      setError('');
    } catch (err) {
      console.error('[StaffTasks] Error:', err);
      setError('Échec du chargement des tâches: ' + err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateTask = async (e) => {
    e.preventDefault();
    
    if (!updateData.status) {
      setError('Le statut est requis');
      return;
    }

    try {
      const token = localStorage.getItem('accessToken');
      const response = await fetch(`${API_BASE_URL}/api/tasks/${selectedTask.id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(updateData)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to update task');
      }

      setSuccess('Tâche mise à jour avec succès');
      setShowUpdateModal(false);
      setSelectedTask(null);
      setUpdateData({ status: '' });
      fetchMyTasks();
      
      setTimeout(() => setSuccess(''), 3000);
    } catch (err) {
      setError(err.message);
    }
  };

  const openUpdateModal = (task) => {
    setSelectedTask(task);
    setUpdateData({
      status: task.status
    });
    setShowUpdateModal(true);
  };

  const formatDate = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleDateString('fr-FR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  };

  const formatDateTime = (dateString) => {
    if (!dateString) return 'N/A';
    return new Date(dateString).toLocaleString('fr-FR', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  const StatCard = ({ icon: Icon, label, value, color }) => (
    <div className="bg-white rounded-lg shadow p-6 flex items-center">
      <div className={`p-3 rounded-full ${color} mr-4`}>
        <Icon className="w-6 h-6 text-white" />
      </div>
      <div>
        <p className="text-sm text-gray-600">{label}</p>
        <p className="text-2xl font-bold">{value}</p>
      </div>
    </div>
  );

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">Mes Tâches</h1>
        <p className="text-gray-600">
          Gérez vos tâches assignées et mettez à jour leur statut
        </p>
      </div>

      {error && (
        <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-4">
          {error}
        </div>
      )}

      {success && (
        <div className="bg-green-100 border border-green-400 text-green-700 px-4 py-3 rounded mb-4">
          {success}
        </div>
      )}

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
        <StatCard 
          icon={Tag} 
          label="Total des Tâches" 
          value={statistics.total} 
          color="bg-blue-500"
        />
        <StatCard 
          icon={Clock} 
          label="En Attente" 
          value={statistics.pending} 
          color="bg-gray-500"
        />
        <StatCard 
          icon={CheckCircle} 
          label="En Cours" 
          value={statistics.in_progress} 
          color="bg-yellow-500"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
        <StatCard 
          icon={CheckCircle} 
          label="Complétées" 
          value={statistics.completed} 
          color="bg-green-500"
        />
        <StatCard 
          icon={AlertCircle} 
          label="Urgentes" 
          value={statistics.urgent} 
          color="bg-red-500"
        />
        <StatCard 
          icon={Calendar} 
          label="En Retard" 
          value={statistics.overdue} 
          color="bg-orange-500"
        />
      </div>

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex items-center mb-4">
          <Filter className="w-5 h-5 mr-2 text-gray-600" />
          <h2 className="text-lg font-semibold">Filtres</h2>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <select
            value={filters.status}
            onChange={(e) => setFilters({ ...filters, status: e.target.value })}
            className="border rounded px-3 py-2"
          >
            <option value="">Tous les Statuts</option>
            <option value="pending">En Attente</option>
            <option value="in_progress">En Cours</option>
            <option value="completed">Complétée</option>
          </select>

          <select
            value={filters.priority}
            onChange={(e) => setFilters({ ...filters, priority: e.target.value })}
            className="border rounded px-3 py-2"
          >
            <option value="">Toutes les Priorités</option>
            <option value="low">Basse</option>
            <option value="medium">Moyenne</option>
            <option value="high">Haute</option>
            <option value="urgent">Urgente</option>
          </select>

          <button
            onClick={() => setFilters({ status: '', priority: '' })}
            className="border border-gray-300 rounded px-3 py-2 hover:bg-gray-50"
          >
            Réinitialiser
          </button>
        </div>
      </div>

      {/* Tasks List */}
      <div className="space-y-4">
        {loading ? (
          <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
            Chargement...
          </div>
        ) : tasks.length === 0 ? (
          <div className="bg-white rounded-lg shadow p-8 text-center text-gray-500">
            Aucune tâche trouvée
          </div>
        ) : (
          tasks.map((task) => (
            <div 
              key={task.id} 
              className={`bg-white rounded-lg shadow p-6 ${task.is_overdue ? 'border-l-4 border-red-500' : ''}`}
            >
              <div className="flex justify-between items-start mb-4">
                <div className="flex-1">
                  <h3 className="text-xl font-semibold mb-2">{task.title}</h3>
                  {task.description && (
                    <p className="text-gray-600 mb-3">{task.description}</p>
                  )}
                  
                  <div className="flex flex-wrap gap-2 mb-3">
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${priorityColors[task.priority]}`}>
                      {task.priority === 'low' ? 'Basse' :
                       task.priority === 'medium' ? 'Moyenne' :
                       task.priority === 'high' ? 'Haute' : 'Urgente'}
                    </span>
                    
                    <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full ${statusColors[task.status]}`}>
                      {task.status === 'pending' ? 'En Attente' :
                       task.status === 'in_progress' ? 'En Cours' : 'Complétée'}
                    </span>
                    
                    <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-purple-100 text-purple-800">
                      {task.category === 'administrative' ? 'Administrative' :
                       task.category === 'technical' ? 'Technique' :
                       task.category === 'maintenance' ? 'Maintenance' :
                       task.category === 'event' ? 'Événement' : 'Autre'}
                    </span>
                    
                    {task.is_overdue && (
                      <span className="inline-flex px-2 py-1 text-xs font-semibold rounded-full bg-red-100 text-red-800">
                        En Retard
                      </span>
                    )}
                  </div>
                </div>
                
                <button
                  onClick={() => openUpdateModal(task)}
                  className="ml-4 px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Mettre à Jour
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                <div className="flex items-center text-gray-600">
                  <User className="w-4 h-4 mr-2" />
                  <span>Assigné par: {task.assigned_by_name || 'N/A'}</span>
                </div>
                
                <div className="flex items-center text-gray-600">
                  <Calendar className="w-4 h-4 mr-2" />
                  <span>Échéance: {formatDate(task.due_date)}</span>
                </div>
                
                <div className="flex items-center text-gray-600">
                  <Clock className="w-4 h-4 mr-2" />
                  <span>Créée: {formatDate(task.created_at)}</span>
                </div>
              </div>

              {task.started_at && (
                <div className="mt-2 text-sm text-gray-600">
                  <Clock className="w-4 h-4 inline mr-2" />
                  Commencée: {formatDateTime(task.started_at)}
                </div>
              )}

              {task.completed_at && (
                <div className="mt-2 text-sm text-green-600">
                  <CheckCircle className="w-4 h-4 inline mr-2" />
                  Complétée: {formatDateTime(task.completed_at)}
                </div>
              )}

              {task.notes && (
                <div className="mt-4 p-3 bg-gray-50 rounded">
                  <div className="flex items-start">
                    <FileText className="w-4 h-4 mr-2 mt-0.5 text-gray-600" />
                    <div>
                      <p className="text-sm font-medium text-gray-700">Notes:</p>
                      <p className="text-sm text-gray-600 whitespace-pre-wrap">{task.notes}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Update Task Modal */}
      {showUpdateModal && selectedTask && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-8 max-w-2xl w-full">
            <h2 className="text-2xl font-bold mb-6">Mettre à Jour la Tâche</h2>
            
            <div className="mb-6 p-4 bg-gray-50 rounded">
              <h3 className="font-semibold mb-2">{selectedTask.title}</h3>
              {selectedTask.description && (
                <p className="text-sm text-gray-600">{selectedTask.description}</p>
              )}
            </div>

            <form onSubmit={handleUpdateTask}>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Nouveau Statut *
                  </label>
                  <select
                    value={updateData.status}
                    onChange={(e) => setUpdateData({ ...updateData, status: e.target.value })}
                    className="w-full border rounded px-3 py-2"
                    required
                  >
                    <option value="">Sélectionner un statut</option>
                    <option value="pending">En Attente</option>
                    <option value="in_progress">En Cours</option>
                    <option value="completed">Complétée</option>
                  </select>
                  <p className="mt-1 text-sm text-gray-500">
                    Note: Vous ne pouvez pas refuser cette tâche (assignation automatique)
                  </p>
                </div>
              </div>

              <div className="flex justify-end space-x-4 mt-6">
                <button
                  type="button"
                  onClick={() => {
                    setShowUpdateModal(false);
                    setSelectedTask(null);
                    setUpdateData({ status: '' });
                  }}
                  className="px-4 py-2 border border-gray-300 rounded hover:bg-gray-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 text-white rounded hover:bg-blue-700"
                >
                  Mettre à Jour
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default StaffTasksDashboard;
