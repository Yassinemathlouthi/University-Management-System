import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  ClipboardCheck, Users, Calendar, AlertCircle, CheckCircle, X, Clock, 
  Save, RefreshCw, ArrowLeft, BookOpen, MapPin, Info
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import Breadcrumb from '../../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherAttendance = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  
  // Get session info from navigation state (from TeacherSessions page)
  const sessionInfo = location.state || {};
  
  const [sessionData, setSessionData] = useState(null);
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [existingAttendance, setExistingAttendance] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [hasChanges, setHasChanges] = useState(false);

  useEffect(() => {
    if (sessionInfo.sessionId && sessionInfo.sessionDate) {
      loadSessionData();
      loadStudents();
      loadExistingAttendance();
    } else {
      setError('Information de séance manquante. Veuillez accéder à cette page depuis "Mes Séances".');
    }
  }, [sessionInfo]);

  const loadSessionData = async () => {
    try {
      setSessionData({
        id: sessionInfo.sessionId,
        date: sessionInfo.sessionDate,
        groupId: sessionInfo.groupId,
        groupName: sessionInfo.groupName,
        subjectName: sessionInfo.subjectName,
        startTime: sessionInfo.startTime,
        endTime: sessionInfo.endTime,
        roomName: sessionInfo.roomName
      });
    } catch (err) {
      console.error('Error loading session data:', err);
    }
  };

  const loadStudents = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');
      
      const response = await axios.get(
        `${API_URL}/api/attendance/session/${sessionInfo.sessionId}/students`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      
      const studentsData = response.data.students || [];
      setStudents(studentsData);
      
      // Initialize attendance state with all present by default
      const initialAttendance = {};
      studentsData.forEach(student => {
        initialAttendance[student.student_id] = 'present';
      });
      setAttendance(initialAttendance);
    } catch (err) {
      console.error('Error loading students:', err);
      setError('Erreur lors du chargement des étudiants');
      toast.error('Impossible de charger les étudiants');
    } finally {
      setLoading(false);
    }
  };

  const loadExistingAttendance = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      
      const response = await axios.get(
        `${API_URL}/api/attendance/session/${sessionInfo.sessionId}/date/${sessionInfo.sessionDate}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      
      const existingRecords = response.data || [];
      
      if (existingRecords.length > 0) {
        // Build attendance object from existing records
        const loadedAttendance = {};
        const existingMap = {};
        
        existingRecords.forEach(record => {
          loadedAttendance[record.student_id] = record.status;
          existingMap[record.student_id] = record;
        });
        
        setAttendance(loadedAttendance);
        setExistingAttendance(existingMap);
        
        toast.success(`Présence déjà marquée pour ${existingRecords.length} étudiants`);
      }
    } catch (err) {
      console.error('Error loading existing attendance:', err);
      // Not a critical error - attendance might just not exist yet
    }
  };

  const handleAttendanceChange = (studentId, status) => {
    setAttendance(prev => ({
      ...prev,
      [studentId]: status
    }));
    setHasChanges(true);
  };

  const handleMarkAllPresent = () => {
    const allPresent = {};
    students.forEach(student => {
      allPresent[student.student_id] = 'present';
    });
    setAttendance(allPresent);
    setHasChanges(true);
  };

  const handleMarkAllAbsent = () => {
    const allAbsent = {};
    students.forEach(student => {
      allAbsent[student.student_id] = 'absent';
    });
    setAttendance(allAbsent);
    setHasChanges(true);
  };

  const handleSaveAttendance = async () => {
    if (!hasChanges && Object.keys(existingAttendance).length > 0) {
      toast.info('Aucun changement à enregistrer');
      return;
    }

    try {
      setSaving(true);
      setError(null);
      const token = localStorage.getItem('accessToken');

      const attendanceRecords = students.map(student => ({
        studentId: student.student_id,
        status: attendance[student.student_id] || 'present',
        notes: null
      }));

      await axios.post(
        `${API_URL}/api/attendance/session/mark`,
        {
          sessionId: sessionInfo.sessionId,
          sessionDate: sessionInfo.sessionDate,
          groupId: sessionInfo.groupId,
          attendanceRecords
        },
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      toast.success(`✅ Présence enregistrée pour ${students.length} étudiants`);
      setHasChanges(false);
      
      // Reload existing attendance to update state
      loadExistingAttendance();
    } catch (err) {
      console.error('Error saving attendance:', err);
      setError('Erreur lors de l\'enregistrement de la présence');
      toast.error('Impossible d\'enregistrer la présence');
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'present': return 'bg-green-50 text-green-700 border-green-300';
      case 'absent': return 'bg-red-50 text-red-700 border-red-300';
      case 'late': return 'bg-yellow-50 text-yellow-700 border-yellow-300';
      case 'excused': return 'bg-blue-50 text-blue-700 border-blue-300';
      default: return 'bg-gray-50 text-gray-700 border-gray-300';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'present': return <CheckCircle className="w-4 h-4" />;
      case 'absent': return <X className="w-4 h-4" />;
      case 'late': return <Clock className="w-4 h-4" />;
      case 'excused': return <AlertCircle className="w-4 h-4" />;
      default: return <CheckCircle className="w-4 h-4" />;
    }
  };

  const stats = {
    present: Object.values(attendance).filter(s => s === 'present').length,
    absent: Object.values(attendance).filter(s => s === 'absent').length,
    late: Object.values(attendance).filter(s => s === 'late').length,
    excused: Object.values(attendance).filter(s => s === 'excused').length,
    total: students.length
  };

  if (!sessionInfo.sessionId || !sessionInfo.sessionDate) {
    return (
      <div className="p-6">
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-6 rounded-lg">
          <div className="flex items-center mb-4">
            <AlertCircle className="w-6 h-6 text-yellow-600 mr-3" />
            <h3 className="text-lg font-semibold text-yellow-900">
              Information manquante
            </h3>
          </div>
          <p className="text-yellow-800 mb-4">
            Veuillez accéder à cette page depuis la page "Mes Séances" pour sélectionner une séance.
          </p>
          <button
            onClick={() => navigate('/teacher/sessions')}
            className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition"
          >
            Aller aux séances
          </button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement des étudiants...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb />
      
      {/* Header */}
      <div className="mb-6">
        <button
          onClick={() => navigate('/teacher/sessions')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour aux séances
        </button>
        
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Marquer les présences</h1>
        <p className="text-gray-600">Gérez les présences pour cette séance</p>
      </div>

      {/* Session Info Card */}
      {sessionData && (
        <div className="bg-white rounded-lg shadow-md p-6 mb-6">
          <div className="flex items-start justify-between mb-4">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-3">
                <BookOpen className="w-6 h-6 text-blue-600" />
                <h2 className="text-xl font-semibold text-gray-900">
                  {sessionData.subjectName}
                </h2>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
                <div className="flex items-center gap-2 text-gray-700">
                  <Users className="w-4 h-4 text-gray-500" />
                  <span className="font-medium">Groupe:</span>
                  <span>{sessionData.groupName}</span>
                </div>
                
                <div className="flex items-center gap-2 text-gray-700">
                  <Calendar className="w-4 h-4 text-gray-500" />
                  <span className="font-medium">Date:</span>
                  <span>{new Date(sessionData.date).toLocaleDateString('fr-FR', { 
                    weekday: 'long', 
                    year: 'numeric', 
                    month: 'long', 
                    day: 'numeric' 
                  })}</span>
                </div>
                
                <div className="flex items-center gap-2 text-gray-700">
                  <Clock className="w-4 h-4 text-gray-500" />
                  <span className="font-medium">Horaire:</span>
                  <span>{sessionData.startTime?.substring(0, 5)} - {sessionData.endTime?.substring(0, 5)}</span>
                </div>
                
                {sessionData.roomName && (
                  <div className="flex items-center gap-2 text-gray-700">
                    <MapPin className="w-4 h-4 text-gray-500" />
                    <span className="font-medium">Salle:</span>
                    <span>{sessionData.roomName}</span>
                  </div>
                )}
              </div>
            </div>

            {Object.keys(existingAttendance).length > 0 && (
              <div className="ml-4 px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm font-medium">
                <CheckCircle className="w-4 h-4 inline mr-1" />
                Déjà marquée
              </div>
            )}
          </div>
        </div>
      )}

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
            <p className="text-red-700">{error}</p>
          </div>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6">
        <div className="bg-white rounded-lg shadow p-4 text-center">
          <div className="text-2xl font-bold text-gray-900">{stats.total}</div>
          <div className="text-sm text-gray-600">Total</div>
        </div>
        <div className="bg-green-50 rounded-lg shadow p-4 text-center border border-green-200">
          <div className="text-2xl font-bold text-green-700">{stats.present}</div>
          <div className="text-sm text-green-600">Présents</div>
        </div>
        <div className="bg-red-50 rounded-lg shadow p-4 text-center border border-red-200">
          <div className="text-2xl font-bold text-red-700">{stats.absent}</div>
          <div className="text-sm text-red-600">Absents</div>
        </div>
        <div className="bg-yellow-50 rounded-lg shadow p-4 text-center border border-yellow-200">
          <div className="text-2xl font-bold text-yellow-700">{stats.late}</div>
          <div className="text-sm text-yellow-600">Retards</div>
        </div>
        <div className="bg-blue-50 rounded-lg shadow p-4 text-center border border-blue-200">
          <div className="text-2xl font-bold text-blue-700">{stats.excused}</div>
          <div className="text-sm text-blue-600">Excusés</div>
        </div>
      </div>

      {/* Quick Actions */}
      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <div className="flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-2">
            <Info className="w-5 h-5 text-gray-500" />
            <span className="text-sm text-gray-600">
              {students.length} étudiants dans ce groupe
            </span>
          </div>
          
          <div className="flex gap-3">
            <button
              onClick={handleMarkAllPresent}
              className="px-4 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200 transition text-sm font-medium"
            >
              Tous présents
            </button>
            <button
              onClick={handleMarkAllAbsent}
              className="px-4 py-2 bg-red-100 text-red-700 rounded-lg hover:bg-red-200 transition text-sm font-medium"
            >
              Tous absents
            </button>
            <button
              onClick={() => {
                loadStudents();
                loadExistingAttendance();
              }}
              className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition text-sm font-medium flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réinitialiser
            </button>
          </div>
        </div>
      </div>

      {/* Students List */}
      {students.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Aucun étudiant
          </h3>
          <p className="text-gray-600">
            Aucun étudiant n'est inscrit dans ce groupe
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  #
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Numéro étudiant
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Nom complet
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Email
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Statut
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {students.map((student, index) => (
                <tr key={student.student_id} className="hover:bg-gray-50 transition">
                  <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-500">
                    {index + 1}
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {student.student_number}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm font-medium text-gray-900">
                      {student.first_name} {student.last_name}
                    </div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="text-sm text-gray-500">{student.email}</div>
                  </td>
                  <td className="px-6 py-4 whitespace-nowrap">
                    <div className="flex justify-center gap-2">
                      {['present', 'absent', 'late', 'excused'].map((status) => (
                        <button
                          key={status}
                          onClick={() => handleAttendanceChange(student.student_id, status)}
                          className={`px-3 py-1.5 rounded-lg border-2 text-xs font-medium transition-all ${
                            attendance[student.student_id] === status
                              ? getStatusColor(status) + ' scale-105'
                              : 'bg-white text-gray-600 border-gray-300 hover:bg-gray-50'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            {getStatusIcon(status)}
                            <span className="capitalize">{
                              status === 'present' ? 'Présent' :
                              status === 'absent' ? 'Absent' :
                              status === 'late' ? 'Retard' :
                              'Excusé'
                            }</span>
                          </div>
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Save Button */}
      {students.length > 0 && (
        <div className="mt-6 flex justify-end gap-4">
          <button
            onClick={() => navigate('/teacher/sessions')}
            className="px-6 py-3 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition font-medium"
          >
            Annuler
          </button>
          <button
            onClick={handleSaveAttendance}
            disabled={saving}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition font-medium flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? (
              <>
                <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                Enregistrement...
              </>
            ) : (
              <>
                <Save className="w-5 h-5" />
                Enregistrer les présences
              </>
            )}
          </button>
        </div>
      )}

      {hasChanges && !saving && (
        <div className="mt-4 text-center text-sm text-orange-600">
          ⚠️ Vous avez des modifications non enregistrées
        </div>
      )}
    </div>
  );
};

export default TeacherAttendance;
