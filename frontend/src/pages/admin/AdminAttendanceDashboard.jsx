import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Users,
  CheckCircle,
  XCircle,
  AlertCircle,
  Filter,
  Search,
  RefreshCw,
  Download,
  Eye,
  ClipboardCheck,
  TrendingUp,
  FileText
} from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const STATUS_COLORS = {
  marked: 'bg-green-100 text-green-800 border-green-300',
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300'
};

const STATUS_LABELS = {
  marked: 'Marquée',
  pending: 'En attente'
};

const getAttendanceRateColor = (rate) => {
  if (rate >= 90) return 'text-green-600';
  if (rate >= 70) return 'text-yellow-600';
  return 'text-red-600';
};

const getAttendanceRateBg = (rate) => {
  if (rate >= 90) return 'bg-green-50 border-green-300';
  if (rate >= 70) return 'bg-yellow-50 border-yellow-300';
  return 'bg-red-50 border-red-300';
};

function AdminAttendanceDashboard() {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statistics, setStatistics] = useState({
    totalSessions: 0,
    markedSessions: 0,
    pendingSessions: 0,
    overallRate: 0
  });

  // Filters
  const [specialties, setSpecialties] = useState([]);
  const [groups, setGroups] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [filters, setFilters] = useState({
    specialtyId: '',
    groupId: '',
    teacherId: '',
    startDate: '',
    endDate: ''
  });

  // Pagination
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0
  });

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSession, setSelectedSession] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [sessionDetails, setSessionDetails] = useState(null);
  const [loadingDetails, setLoadingDetails] = useState(false);

  useEffect(() => {
    loadSpecialties();
    loadTeachers();
  }, []);

  useEffect(() => {
    if (filters.specialtyId) {
      loadGroups(filters.specialtyId);
    } else {
      setGroups([]);
      setFilters(prev => ({ ...prev, groupId: '' }));
    }
  }, [filters.specialtyId]);

  useEffect(() => {
    loadAttendanceData();
  }, [filters, pagination.page]);

  const loadSpecialties = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/specialites`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setSpecialties(response.data || []);
    } catch (error) {
      console.error('Error loading specialties:', error);
    }
  };

  const loadGroups = async (specialtyId) => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/groupes?program_id=${specialtyId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setGroups(response.data || []);
    } catch (error) {
      console.error('Error loading groups:', error);
    }
  };

  const loadTeachers = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/teachers`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setTeachers(response.data || []);
    } catch (error) {
      console.error('Error loading teachers:', error);
    }
  };

  const loadAttendanceData = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const params = new URLSearchParams({
        page: pagination.page,
        limit: pagination.limit
      });

      if (filters.specialtyId) params.append('specialtyId', filters.specialtyId);
      if (filters.groupId) params.append('groupId', filters.groupId);
      if (filters.teacherId) params.append('teacherId', filters.teacherId);
      if (filters.startDate) params.append('startDate', filters.startDate);
      if (filters.endDate) params.append('endDate', filters.endDate);

      const response = await axios.get(
        `${API_URL}/api/attendance/admin/overview?${params}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      setSessions(response.data.sessions || []);
      setStatistics(response.data.statistics || {
        totalSessions: 0,
        markedSessions: 0,
        pendingSessions: 0,
        overallRate: 0
      });
      setPagination(prev => ({
        ...prev,
        total: response.data.total || 0
      }));
    } catch (error) {
      console.error('Error loading attendance data:', error);
      toast.error('Erreur lors du chargement des données');
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = async (session) => {
    setSelectedSession(session);
    setShowDetailsModal(true);
    setLoadingDetails(true);

    try {
      const token = localStorage.getItem('accessToken');
      
      // Convert session_date to local date format (YYYY-MM-DD)
      // The database stores dates in UTC, so we need to convert to local date
      const dateObj = new Date(session.session_date);
      const localDate = dateObj.toLocaleDateString('en-CA'); // en-CA format gives YYYY-MM-DD
      
      console.log('Fetching attendance for session:', session.session_id, 'date:', localDate);
      
      const response = await axios.get(
        `${API_URL}/api/attendance/session/${session.session_id}/date/${localDate}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      setSessionDetails(response.data || []);
    } catch (error) {
      console.error('Error loading session details:', error);
      toast.error('Erreur lors du chargement des détails');
    } finally {
      setLoadingDetails(false);
    }
  };

  const filteredSessions = sessions.filter(session => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      session.group_name?.toLowerCase().includes(query) ||
      session.teacher_name?.toLowerCase().includes(query) ||
      session.subject_name?.toLowerCase().includes(query)
    );
  });

  const totalPages = Math.ceil(pagination.total / pagination.limit);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Gestion des Présences</h1>
              <p className="text-blue-100">Vue d'ensemble de l'assiduité des étudiants</p>
            </div>
            <ClipboardCheck className="w-16 h-16 opacity-80" />
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total Séances</p>
                <p className="text-2xl font-bold text-blue-600">{statistics.totalSessions}</p>
              </div>
              <Calendar className="w-10 h-10 text-blue-600 opacity-50" />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Présences Marquées</p>
                <p className="text-2xl font-bold text-green-600">{statistics.markedSessions}</p>
              </div>
              <CheckCircle className="w-10 h-10 text-green-600 opacity-50" />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">En Attente</p>
                <p className="text-2xl font-bold text-yellow-600">{statistics.pendingSessions}</p>
              </div>
              <AlertCircle className="w-10 h-10 text-yellow-600 opacity-50" />
            </div>
          </div>

          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Taux Global</p>
                <p className={`text-2xl font-bold ${getAttendanceRateColor(statistics.overallRate)}`}>
                  {statistics.overallRate.toFixed(1)}%
                </p>
              </div>
              <TrendingUp className="w-10 h-10 text-purple-600 opacity-50" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center gap-2 mb-4">
            <Filter className="w-5 h-5 text-gray-600" />
            <h2 className="text-lg font-semibold text-gray-900">Filtres</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Spécialité</label>
              <select
                value={filters.specialtyId}
                onChange={(e) => setFilters(prev => ({ ...prev, specialtyId: e.target.value, groupId: '' }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Toutes les spécialités</option>
                {specialties.map(s => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Groupe</label>
              <select
                value={filters.groupId}
                onChange={(e) => setFilters(prev => ({ ...prev, groupId: e.target.value }))}
                disabled={!filters.specialtyId}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
              >
                <option value="">Tous les groupes</option>
                {groups.map(g => (
                  <option key={g.id} value={g.id}>{g.name}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Enseignant</label>
              <select
                value={filters.teacherId}
                onChange={(e) => setFilters(prev => ({ ...prev, teacherId: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Tous les enseignants</option>
                {teachers.map(t => (
                  <option key={t.user_id} value={t.user_id}>
                    {t.first_name} {t.last_name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Début</label>
              <input
                type="date"
                value={filters.startDate}
                onChange={(e) => setFilters(prev => ({ ...prev, startDate: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date Fin</label>
              <input
                type="date"
                value={filters.endDate}
                onChange={(e) => setFilters(prev => ({ ...prev, endDate: e.target.value }))}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 mt-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher par groupe, enseignant ou matière..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <button
              onClick={loadAttendanceData}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
            >
              <RefreshCw className="w-4 h-4" />
              Actualiser
            </button>
          </div>
        </div>

        {/* Sessions Table */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center p-12">
              <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="text-center p-12">
              <AlertCircle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">Aucune séance trouvée</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Groupe</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Enseignant</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Matière</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date & Heure</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Total</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Présents</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Absents</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Taux</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredSessions.map((session, index) => {
                    const attendanceRate = session.total_students > 0 
                      ? (session.present_count / session.total_students * 100) 
                      : 0;
                    
                    return (
                      <tr key={index} className="hover:bg-gray-50">
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <Users className="w-4 h-4 text-gray-400" />
                            <span className="font-medium text-sm">{session.group_name}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm text-gray-900">{session.teacher_name}</span>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm text-gray-900">{session.subject_name}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm">
                            <div className="text-gray-900">{new Date(session.session_date).toLocaleDateString('fr-FR')}</div>
                            <div className="text-gray-500">{session.start_time} - {session.end_time}</div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="text-sm font-medium text-gray-900">{session.total_students}</span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1">
                            <CheckCircle className="w-4 h-4 text-green-600" />
                            <span className="text-sm font-medium text-green-600">{session.present_count}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-1">
                            <XCircle className="w-4 h-4 text-red-600" />
                            <span className="text-sm font-medium text-red-600">{session.absent_count}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-2 py-1 text-xs font-semibold rounded-full border ${getAttendanceRateBg(attendanceRate)}`}>
                            <span className={getAttendanceRateColor(attendanceRate)}>
                              {attendanceRate.toFixed(1)}%
                            </span>
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full border ${STATUS_COLORS[session.status]}`}>
                            {STATUS_LABELS[session.status]}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <button
                            onClick={() => handleViewDetails(session)}
                            className="flex items-center gap-1 text-blue-600 hover:text-blue-800 font-medium text-sm"
                          >
                            <Eye className="w-4 h-4" />
                            Détails
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-lg shadow px-6 py-4">
            <p className="text-sm text-gray-700">
              Page <span className="font-medium">{pagination.page}</span> sur <span className="font-medium">{totalPages}</span>
              {' • '}
              <span className="font-medium">{pagination.total}</span> résultats
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                disabled={pagination.page === 1}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Précédent
              </button>
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page >= totalPages}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Suivant
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Details Modal */}
      {showDetailsModal && selectedSession && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-gradient-to-r from-blue-600 to-indigo-600 p-6 text-white">
              <h2 className="text-2xl font-bold mb-2">Détails de Présence</h2>
              <p className="text-blue-100">Liste complète des étudiants présents et absents</p>
            </div>

            <div className="p-6 space-y-6">
              {/* Session Info */}
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <span className="text-xs font-medium text-gray-600 uppercase">Groupe</span>
                    <p className="text-gray-900 font-semibold">{selectedSession.group_name}</p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-gray-600 uppercase">Enseignant</span>
                    <p className="text-gray-900 font-semibold">{selectedSession.teacher_name}</p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-gray-600 uppercase">Matière</span>
                    <p className="text-gray-900 font-semibold">{selectedSession.subject_name}</p>
                  </div>
                  <div>
                    <span className="text-xs font-medium text-gray-600 uppercase">Date & Heure</span>
                    <p className="text-gray-900 font-semibold">
                      {new Date(selectedSession.session_date).toLocaleDateString('fr-FR')}
                    </p>
                    <p className="text-sm text-gray-600">{selectedSession.start_time} - {selectedSession.end_time}</p>
                  </div>
                </div>
              </div>

              {/* Attendance Details */}
              {loadingDetails ? (
                <div className="flex items-center justify-center py-12">
                  <RefreshCw className="w-8 h-8 animate-spin text-blue-600" />
                  <span className="ml-3 text-gray-600">Chargement des détails...</span>
                </div>
              ) : sessionDetails && sessionDetails.length > 0 ? (
                <div className="space-y-6">
                  {/* Summary Statistics */}
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <div className="bg-gray-50 border border-gray-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-gray-600 uppercase">Total Étudiants</p>
                          <p className="text-2xl font-bold text-gray-900">{sessionDetails.length}</p>
                        </div>
                        <Users className="w-8 h-8 text-gray-400" />
                      </div>
                    </div>
                    <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-green-600 uppercase">Présents</p>
                          <p className="text-2xl font-bold text-green-600">
                            {sessionDetails.filter(s => s.status === 'present').length}
                          </p>
                        </div>
                        <CheckCircle className="w-8 h-8 text-green-400" />
                      </div>
                    </div>
                    <div className="bg-red-50 border border-red-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-red-600 uppercase">Absents</p>
                          <p className="text-2xl font-bold text-red-600">
                            {sessionDetails.filter(s => s.status === 'absent').length}
                          </p>
                        </div>
                        <XCircle className="w-8 h-8 text-red-400" />
                      </div>
                    </div>
                    <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-xs font-medium text-blue-600 uppercase">Excusés</p>
                          <p className="text-2xl font-bold text-blue-600">
                            {sessionDetails.filter(s => s.status === 'excused').length}
                          </p>
                        </div>
                        <AlertCircle className="w-8 h-8 text-blue-400" />
                      </div>
                    </div>
                  </div>

                  {/* Students Lists - Two Column Layout */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Present Students */}
                    <div className="border border-green-200 rounded-lg overflow-hidden">
                      <div className="bg-green-50 border-b border-green-200 px-4 py-3">
                        <h3 className="font-semibold text-green-900 flex items-center gap-2">
                          <CheckCircle className="w-5 h-5" />
                          Étudiants Présents ({sessionDetails.filter(s => s.status === 'present').length})
                        </h3>
                      </div>
                      <div className="max-h-96 overflow-y-auto">
                        {sessionDetails.filter(s => s.status === 'present').length > 0 ? (
                          <ul className="divide-y divide-gray-200">
                            {sessionDetails
                              .filter(s => s.status === 'present')
                              .map((student, idx) => (
                                <li key={student.id} className="px-4 py-3 hover:bg-green-50">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                      <span className="flex items-center justify-center w-8 h-8 bg-green-100 text-green-700 rounded-full text-sm font-semibold">
                                        {idx + 1}
                                      </span>
                                      <div>
                                        <p className="font-medium text-gray-900">
                                          {student.last_name} {student.first_name}
                                        </p>
                                        {student.student_number && (
                                          <p className="text-xs text-gray-500">N° {student.student_number}</p>
                                        )}
                                      </div>
                                    </div>
                                    <CheckCircle className="w-5 h-5 text-green-600" />
                                  </div>
                                  {student.notes && (
                                    <p className="mt-2 text-sm text-gray-600 ml-11 italic">{student.notes}</p>
                                  )}
                                </li>
                              ))}
                          </ul>
                        ) : (
                          <div className="px-4 py-8 text-center text-gray-500">
                            <CheckCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                            <p>Aucun étudiant présent</p>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Absent Students */}
                    <div className="border border-red-200 rounded-lg overflow-hidden">
                      <div className="bg-red-50 border-b border-red-200 px-4 py-3">
                        <h3 className="font-semibold text-red-900 flex items-center gap-2">
                          <XCircle className="w-5 h-5" />
                          Étudiants Absents ({sessionDetails.filter(s => s.status === 'absent').length})
                        </h3>
                      </div>
                      <div className="max-h-96 overflow-y-auto">
                        {sessionDetails.filter(s => s.status === 'absent').length > 0 ? (
                          <ul className="divide-y divide-gray-200">
                            {sessionDetails
                              .filter(s => s.status === 'absent')
                              .map((student, idx) => (
                                <li key={student.id} className="px-4 py-3 hover:bg-red-50">
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                      <span className="flex items-center justify-center w-8 h-8 bg-red-100 text-red-700 rounded-full text-sm font-semibold">
                                        {idx + 1}
                                      </span>
                                      <div>
                                        <p className="font-medium text-gray-900">
                                          {student.last_name} {student.first_name}
                                        </p>
                                        {student.student_number && (
                                          <p className="text-xs text-gray-500">N° {student.student_number}</p>
                                        )}
                                      </div>
                                    </div>
                                    <XCircle className="w-5 h-5 text-red-600" />
                                  </div>
                                  {student.notes && (
                                    <p className="mt-2 text-sm text-gray-600 ml-11 italic">{student.notes}</p>
                                  )}
                                </li>
                              ))}
                          </ul>
                        ) : (
                          <div className="px-4 py-8 text-center text-gray-500">
                            <XCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                            <p>Aucun étudiant absent</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Excused Students (if any) */}
                  {sessionDetails.filter(s => s.status === 'excused').length > 0 && (
                    <div className="border border-blue-200 rounded-lg overflow-hidden">
                      <div className="bg-blue-50 border-b border-blue-200 px-4 py-3">
                        <h3 className="font-semibold text-blue-900 flex items-center gap-2">
                          <AlertCircle className="w-5 h-5" />
                          Absences Excusées ({sessionDetails.filter(s => s.status === 'excused').length})
                        </h3>
                      </div>
                      <div className="max-h-64 overflow-y-auto">
                        <ul className="divide-y divide-gray-200">
                          {sessionDetails
                            .filter(s => s.status === 'excused')
                            .map((student, idx) => (
                              <li key={student.id} className="px-4 py-3 hover:bg-blue-50">
                                <div className="flex items-center justify-between">
                                  <div className="flex items-center gap-3">
                                    <span className="flex items-center justify-center w-8 h-8 bg-blue-100 text-blue-700 rounded-full text-sm font-semibold">
                                      {idx + 1}
                                    </span>
                                    <div>
                                      <p className="font-medium text-gray-900">
                                        {student.last_name} {student.first_name}
                                      </p>
                                      {student.student_number && (
                                        <p className="text-xs text-gray-500">N° {student.student_number}</p>
                                      )}
                                    </div>
                                  </div>
                                  <AlertCircle className="w-5 h-5 text-blue-600" />
                                </div>
                                {student.notes && (
                                  <p className="mt-2 text-sm text-gray-600 ml-11 italic">{student.notes}</p>
                                )}
                              </li>
                            ))}
                        </ul>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="text-center py-12">
                  <FileText className="w-16 h-16 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-600 text-lg">Aucune présence marquée pour cette séance</p>
                  <p className="text-gray-500 text-sm mt-2">Les présences n'ont pas encore été enregistrées</p>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-200 bg-gray-50 flex justify-end gap-3">
              {sessionDetails && sessionDetails.length > 0 && (
                <button
                  onClick={() => {
                    toast.success('Export en cours de développement');
                  }}
                  className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  <Download className="w-4 h-4" />
                  Exporter
                </button>
              )}
              <button
                onClick={() => {
                  setShowDetailsModal(false);
                  setSelectedSession(null);
                  setSessionDetails(null);
                }}
                className="px-6 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 font-medium"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminAttendanceDashboard;
