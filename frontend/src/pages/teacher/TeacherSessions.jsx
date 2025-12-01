import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useNavigate } from 'react-router-dom';
import Breadcrumb from '../../components/Breadcrumb';
import {
  Calendar,
  Clock,
  Users,
  MapPin,
  BookOpen,
  CheckCircle,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  Filter,
  RefreshCw,
  ClipboardCheck,
  Eye,
  FileText
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

const SESSION_TYPE_COLORS = {
  Cours: 'bg-blue-50 border-blue-300 text-blue-800',
  TD: 'bg-green-50 border-green-300 text-green-800',
  TP: 'bg-purple-50 border-purple-300 text-purple-800',
  Examen: 'bg-red-50 border-red-300 text-red-800',
  Soutenance: 'bg-pink-50 border-pink-300 text-pink-800'
};

const TeacherSessions = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Filters
  const [selectedWeek, setSelectedWeek] = useState(getCurrentWeek());
  const [selectedGroup, setSelectedGroup] = useState('all');
  const [selectedStatus, setSelectedStatus] = useState('all');
  const [groups, setGroups] = useState([]);

  useEffect(() => {
    if (user?.id) {
      loadSessions();
      loadGroups();
    }
  }, [user, selectedWeek, selectedGroup, selectedStatus]);

  function getCurrentWeek() {
    const now = new Date();
    const startOfYear = new Date(now.getFullYear(), 0, 1);
    const days = Math.floor((now - startOfYear) / (24 * 60 * 60 * 1000));
    return Math.ceil((days + startOfYear.getDay() + 1) / 7);
  }

  function getWeekDateRange(weekNumber) {
    const year = new Date().getFullYear();
    const firstDay = new Date(year, 0, 1);
    const daysOffset = (weekNumber - 1) * 7;
    const weekStart = new Date(firstDay.setDate(firstDay.getDate() + daysOffset - firstDay.getDay() + 1));
    const weekEnd = new Date(weekStart);
    weekEnd.setDate(weekStart.getDate() + 6);
    
    return {
      start: weekStart,
      end: weekEnd,
      startStr: weekStart.toLocaleDateString('fr-FR'),
      endStr: weekEnd.toLocaleDateString('fr-FR')
    };
  }

  const loadSessions = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');
      
      const weekRange = getWeekDateRange(selectedWeek);
      
      // Get all schedule sessions for this teacher
      const params = new URLSearchParams({
        teacher: user.id
      });
      
      if (selectedGroup !== 'all') {
        params.append('group', selectedGroup);
      }

      const response = await axios.get(
        `${API_URL}/api/schedules/admin/sessions?${params.toString()}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      let sessionsData = response.data || [];
      
      // Enhance sessions with this week's dates and attendance status
      const enhancedSessions = await Promise.all(
        sessionsData.map(async (session) => {
          // Calculate the actual date for this session in the selected week
          const weekStart = weekRange.start;
          const sessionDate = new Date(weekStart);
          sessionDate.setDate(weekStart.getDate() + (session.day_of_week - 1));
          
          // Check if attendance has been marked for this session on this date
          try {
            const attendanceRes = await axios.get(
              `${API_URL}/api/attendance/session/${session.id}/date/${sessionDate.toISOString().split('T')[0]}`,
              {
                headers: { 'Authorization': `Bearer ${token}` }
              }
            );
            
            return {
              ...session,
              sessionDate: sessionDate.toISOString().split('T')[0],
              sessionDateObj: sessionDate,
              attendanceMarked: attendanceRes.data && attendanceRes.data.length > 0,
              attendanceCount: attendanceRes.data ? attendanceRes.data.length : 0
            };
          } catch (err) {
            return {
              ...session,
              sessionDate: sessionDate.toISOString().split('T')[0],
              sessionDateObj: sessionDate,
              attendanceMarked: false,
              attendanceCount: 0
            };
          }
        })
      );

      // Filter by status
      let filteredSessions = enhancedSessions;
      if (selectedStatus === 'marked') {
        filteredSessions = enhancedSessions.filter(s => s.attendanceMarked);
      } else if (selectedStatus === 'pending') {
        filteredSessions = enhancedSessions.filter(s => !s.attendanceMarked);
      }

      // Sort by date and time
      filteredSessions.sort((a, b) => {
        const dateCompare = a.sessionDateObj - b.sessionDateObj;
        if (dateCompare !== 0) return dateCompare;
        return a.start_time.localeCompare(b.start_time);
      });

      setSessions(filteredSessions);
    } catch (err) {
      console.error('Error loading sessions:', err);
      setError('Erreur lors du chargement des séances');
      toast.error('Impossible de charger les séances');
    } finally {
      setLoading(false);
    }
  };

  const loadGroups = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(
        `${API_URL}/api/schedules/admin/sessions?teacher=${user.id}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      const uniqueGroups = [...new Set(
        (response.data || [])
          .filter(s => s.group_id && s.group_name)
          .map(s => JSON.stringify({ id: s.group_id, name: s.group_name }))
      )].map(g => JSON.parse(g));

      setGroups(uniqueGroups);
    } catch (err) {
      console.error('Error loading groups:', err);
    }
  };

  const handleMarkAttendance = (session) => {
    navigate('/teacher/attendance', {
      state: {
        sessionId: session.id,
        sessionDate: session.sessionDate,
        groupId: session.group_id,
        groupName: session.group_name,
        subjectName: session.subject_name,
        startTime: session.start_time,
        endTime: session.end_time,
        roomName: session.room_name
      }
    });
  };

  const handleViewStudents = (session) => {
    navigate('/teacher/groups', {
      state: { groupId: session.group_id }
    });
  };

  const isPastSession = (session) => {
    const now = new Date();
    const sessionDateTime = new Date(`${session.sessionDate}T${session.start_time}`);
    return sessionDateTime < now;
  };

  const isTodaySession = (session) => {
    const today = new Date().toISOString().split('T')[0];
    return session.sessionDate === today;
  };

  const weekRange = getWeekDateRange(selectedWeek);

  if (loading && sessions.length === 0) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement des séances...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Breadcrumb */}
      <Breadcrumb />
      
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Mes Séances</h1>
        <p className="text-gray-600">Gérez vos séances et marquez les présences</p>
      </div>

      {/* Filters and Controls */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          {/* Week Navigation */}
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSelectedWeek(w => w - 1)}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
            
            <div className="text-center">
              <div className="font-semibold text-gray-900">
                Semaine {selectedWeek}
              </div>
              <div className="text-sm text-gray-600">
                {weekRange.startStr} - {weekRange.endStr}
              </div>
            </div>
            
            <button
              onClick={() => setSelectedWeek(w => w + 1)}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
            >
              <ChevronRight className="w-5 h-5" />
            </button>

            <button
              onClick={() => setSelectedWeek(getCurrentWeek())}
              className="px-3 py-2 text-sm bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition"
            >
              Aujourd'hui
            </button>
          </div>

          {/* Filters */}
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex items-center gap-2">
              <Filter className="w-4 h-4 text-gray-500" />
              <select
                value={selectedGroup}
                onChange={(e) => setSelectedGroup(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
              >
                <option value="all">Tous les groupes</option>
                {groups.map(group => (
                  <option key={group.id} value={group.id}>
                    {group.name}
                  </option>
                ))}
              </select>
            </div>

            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent text-sm"
            >
              <option value="all">Toutes les séances</option>
              <option value="pending">Présence non marquée</option>
              <option value="marked">Présence marquée</option>
            </select>

            <button
              onClick={loadSessions}
              className="p-2 hover:bg-gray-100 rounded-lg transition"
              title="Actualiser"
            >
              <RefreshCw className="w-5 h-5 text-gray-600" />
            </button>
          </div>
        </div>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
            <p className="text-red-700">{error}</p>
          </div>
        </div>
      )}

      {/* Sessions List */}
      {sessions.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Calendar className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Aucune séance
          </h3>
          <p className="text-gray-600">
            Aucune séance trouvée pour cette semaine
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {sessions.map((session) => {
            const isToday = isTodaySession(session);
            const isPast = isPastSession(session);
            
            return (
              <div
                key={`${session.id}-${session.sessionDate}`}
                className={`bg-white rounded-lg shadow hover:shadow-md transition-shadow p-5 border-l-4 ${
                  isToday ? 'border-blue-500 bg-blue-50' :
                  session.attendanceMarked ? 'border-green-500' :
                  isPast ? 'border-orange-500' : 'border-gray-300'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    {/* Session Header */}
                    <div className="flex items-center gap-3 mb-3">
                      <div className={`px-3 py-1 rounded-full text-sm font-medium ${
                        SESSION_TYPE_COLORS[session.session_type] || 'bg-gray-100 text-gray-800'
                      }`}>
                        {session.session_type}
                      </div>
                      
                      {isToday && (
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs font-medium rounded">
                          Aujourd'hui
                        </span>
                      )}
                      
                      {session.attendanceMarked ? (
                        <span className="flex items-center gap-1 px-2 py-1 bg-green-100 text-green-700 text-xs font-medium rounded">
                          <CheckCircle className="w-3 h-3" />
                          Présence marquée
                        </span>
                      ) : isPast ? (
                        <span className="flex items-center gap-1 px-2 py-1 bg-orange-100 text-orange-700 text-xs font-medium rounded">
                          <AlertCircle className="w-3 h-3" />
                          En attente
                        </span>
                      ) : null}
                    </div>

                    {/* Session Info */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <div className="flex items-center gap-2 text-gray-900 font-semibold mb-2">
                          <BookOpen className="w-5 h-5 text-blue-600" />
                          {session.subject_name || 'Matière'}
                        </div>
                        {session.subject_code && (
                          <p className="text-sm text-gray-600 ml-7">{session.subject_code}</p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-gray-700">
                          <Calendar className="w-4 h-4 text-gray-500" />
                          <span className="font-medium">
                            {DAYS[session.sessionDateObj.getDay()]} {session.sessionDateObj.toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                        
                        <div className="flex items-center gap-2 text-gray-700">
                          <Clock className="w-4 h-4 text-gray-500" />
                          <span>{session.start_time?.substring(0, 5)} - {session.end_time?.substring(0, 5)}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 text-gray-700">
                        <Users className="w-4 h-4 text-gray-500" />
                        <span>{session.group_name || 'Groupe non défini'}</span>
                      </div>

                      {session.room_name && session.room_name !== 'null' && (
                        <div className="flex items-center gap-2 text-gray-700">
                          <MapPin className="w-4 h-4 text-gray-500" />
                          <span>{session.room_code ? `${session.room_code} - ` : ''}{session.room_name}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex flex-col gap-2 ml-4">
                    <button
                      onClick={() => handleMarkAttendance(session)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors whitespace-nowrap ${
                        session.attendanceMarked
                          ? 'bg-green-600 hover:bg-green-700 text-white'
                          : 'bg-blue-600 hover:bg-blue-700 text-white'
                      }`}
                    >
                      <ClipboardCheck className="w-4 h-4" />
                      {session.attendanceMarked ? 'Modifier' : 'Marquer'}
                    </button>

                    <button
                      onClick={() => handleViewStudents(session)}
                      className="flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      <Eye className="w-4 h-4" />
                      Étudiants
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Summary Stats */}
      <div className="mt-6 bg-white rounded-lg shadow p-6">
        <h3 className="font-semibold text-gray-900 mb-4">Résumé de la semaine</h3>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="text-center p-4 bg-blue-50 rounded-lg">
            <div className="text-2xl font-bold text-blue-600">{sessions.length}</div>
            <div className="text-sm text-gray-600">Total séances</div>
          </div>
          <div className="text-center p-4 bg-green-50 rounded-lg">
            <div className="text-2xl font-bold text-green-600">
              {sessions.filter(s => s.attendanceMarked).length}
            </div>
            <div className="text-sm text-gray-600">Présence marquée</div>
          </div>
          <div className="text-center p-4 bg-orange-50 rounded-lg">
            <div className="text-2xl font-bold text-orange-600">
              {sessions.filter(s => isPastSession(s) && !s.attendanceMarked).length}
            </div>
            <div className="text-sm text-gray-600">En attente</div>
          </div>
          <div className="text-center p-4 bg-purple-50 rounded-lg">
            <div className="text-2xl font-bold text-purple-600">
              {[...new Set(sessions.map(s => s.group_id))].length}
            </div>
            <div className="text-sm text-gray-600">Groupes différents</div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TeacherSessions;
