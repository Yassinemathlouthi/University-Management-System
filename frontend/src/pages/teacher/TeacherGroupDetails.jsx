import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthProvider';
import {
  Users,
  ArrowLeft,
  UserCheck,
  Award,
  Calendar,
  Mail,
  Phone,
  BookOpen,
  TrendingUp,
  AlertCircle,
  RefreshCw,
  ChevronRight
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import Breadcrumb from '../../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherGroupDetails = () => {
  const { groupId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuth();
  
  const [groupInfo, setGroupInfo] = useState(location.state?.groupData || null);
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (groupId) {
      loadGroupDetails();
    }
  }, [groupId]);

  const loadGroupDetails = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');
      
      // Get group students
      const studentsRes = await axios.get(
        `${API_URL}/api/groupes/${groupId}/students`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      const studentsData = studentsRes.data || [];
      
      // For each student, fetch their stats
      const studentsWithStats = await Promise.all(
        studentsData.map(async (student) => {
          try {
            // Get attendance stats
            let attendanceRate = 0;
            try {
              const attRes = await axios.get(
                `${API_URL}/api/attendance/student/${student.student_id}/stats`,
                { headers: { 'Authorization': `Bearer ${token}` } }
              );
              attendanceRate = attRes.data?.attendance_rate || 0;
            } catch (err) {
              console.warn(`Could not fetch attendance for student ${student.student_id}`);
            }
            
            // Get grade average
            let gradeAverage = 0;
            try {
              const gradeRes = await axios.get(
                `${API_URL}/api/grades/student/${student.student_id}/average`,
                { headers: { 'Authorization': `Bearer ${token}` } }
              );
              gradeAverage = gradeRes.data?.average || 0;
            } catch (err) {
              console.warn(`Could not fetch grades for student ${student.student_id}`);
            }
            
            return {
              ...student,
              attendanceRate: parseFloat(attendanceRate).toFixed(1),
              gradeAverage: parseFloat(gradeAverage).toFixed(2)
            };
          } catch (err) {
            console.error(`Error fetching stats for student ${student.student_id}:`, err);
            return {
              ...student,
              attendanceRate: 0,
              gradeAverage: 0
            };
          }
        })
      );
      
      setStudents(studentsWithStats);
      
      // If we don't have group info, fetch it
      if (!groupInfo) {
        try {
          const groupRes = await axios.get(
            `${API_URL}/api/groupes/${groupId}`,
            { headers: { 'Authorization': `Bearer ${token}` } }
          );
          setGroupInfo(groupRes.data);
        } catch (err) {
          console.warn('Could not fetch group info');
        }
      }
    } catch (err) {
      console.error('Error loading group details:', err);
      setError('Erreur lors du chargement des détails du groupe');
      toast.error('Impossible de charger les étudiants');
    } finally {
      setLoading(false);
    }
  };

  const calculateGroupStats = () => {
    if (students.length === 0) {
      return { avgAttendance: 0, avgGrade: 0, passRate: 0 };
    }
    
    const avgAttendance = students.reduce((sum, s) => 
      sum + parseFloat(s.attendanceRate || 0), 0
    ) / students.length;
    
    const validGrades = students.filter(s => parseFloat(s.gradeAverage) > 0);
    const avgGrade = validGrades.length > 0
      ? validGrades.reduce((sum, s) => sum + parseFloat(s.gradeAverage), 0) / validGrades.length
      : 0;
    
    const passing = students.filter(s => parseFloat(s.gradeAverage) >= 10).length;
    const passRate = validGrades.length > 0 ? (passing / validGrades.length) * 100 : 0;
    
    return {
      avgAttendance: avgAttendance.toFixed(1),
      avgGrade: avgGrade.toFixed(2),
      passRate: passRate.toFixed(0)
    };
  };

  const stats = calculateGroupStats();

  const handleViewStudentProfile = (studentId) => {
    navigate(`/teacher/students/${studentId}`);
  };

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
          onClick={() => navigate('/teacher/groups')}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4 transition"
        >
          <ArrowLeft size={20} />
          Retour aux groupes
        </button>
        
        <div className="flex items-start justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900 mb-2">
              {groupInfo?.name || `Groupe ${groupId}`}
            </h1>
            {groupInfo?.code && (
              <p className="text-gray-600">Code: {groupInfo.code}</p>
            )}
          </div>
          
          <button
            onClick={loadGroupDetails}
            className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser
          </button>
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

      {/* Group Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-blue-50 rounded-xl p-6 border border-blue-200">
          <div className="flex items-center justify-between mb-2">
            <Users className="text-blue-600" size={24} />
            <span className="text-3xl font-bold text-blue-700">{students.length}</span>
          </div>
          <p className="text-sm text-blue-600">Étudiants Total</p>
        </div>

        <div className="bg-green-50 rounded-xl p-6 border border-green-200">
          <div className="flex items-center justify-between mb-2">
            <UserCheck className="text-green-600" size={24} />
            <span className="text-3xl font-bold text-green-700">{stats.avgAttendance}%</span>
          </div>
          <p className="text-sm text-green-600">Assiduité Moyenne</p>
        </div>

        <div className="bg-purple-50 rounded-xl p-6 border border-purple-200">
          <div className="flex items-center justify-between mb-2">
            <Award className="text-purple-600" size={24} />
            <span className="text-3xl font-bold text-purple-700">{stats.avgGrade}</span>
          </div>
          <p className="text-sm text-purple-600">Moyenne Générale</p>
        </div>

        <div className="bg-amber-50 rounded-xl p-6 border border-amber-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="text-amber-600" size={24} />
            <span className="text-3xl font-bold text-amber-700">{stats.passRate}%</span>
          </div>
          <p className="text-sm text-amber-600">Taux de Réussite</p>
        </div>
      </div>

      {/* Subjects taught to this group */}
      {groupInfo?.subjects && groupInfo.subjects.length > 0 && (
        <div className="bg-white rounded-xl shadow-md p-6 mb-6">
          <div className="flex items-center gap-2 mb-4">
            <BookOpen className="text-gray-600" size={20} />
            <h2 className="text-lg font-semibold text-gray-900">Matières Enseignées</h2>
          </div>
          <div className="flex flex-wrap gap-2">
            {groupInfo.subjects.map((subject, index) => (
              <span
                key={index}
                className="px-3 py-1 bg-blue-100 text-blue-700 rounded-full text-sm font-medium"
              >
                {subject}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Students List */}
      <div className="bg-white rounded-xl shadow-md overflow-hidden">
        <div className="px-6 py-4 bg-gray-50 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">Liste des Étudiants</h2>
        </div>

        {students.length === 0 ? (
          <div className="p-12 text-center">
            <Users size={64} className="mx-auto mb-4 text-gray-400" />
            <p className="text-gray-600 text-lg">Aucun étudiant dans ce groupe</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">#</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">N° Étudiant</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Nom Complet</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Email</th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase">Assiduité</th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase">Moyenne</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {students.map((student, index) => {
                  const attendance = parseFloat(student.attendanceRate || 0);
                  const grade = parseFloat(student.gradeAverage || 0);
                  
                  return (
                    <tr key={student.student_id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-gray-600">{index + 1}</td>
                      <td className="px-6 py-4 text-sm font-medium text-gray-900">
                        {student.student_number || '--'}
                      </td>
                      <td className="px-6 py-4">
                        <div className="font-medium text-gray-900">
                          {student.first_name} {student.last_name}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">
                        <div className="flex items-center gap-2">
                          <Mail size={14} className="text-gray-400" />
                          {student.email || '--'}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          attendance >= 80 ? 'bg-green-100 text-green-700' :
                          attendance >= 60 ? 'bg-yellow-100 text-yellow-700' :
                          attendance > 0 ? 'bg-red-100 text-red-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {attendance}%
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          grade >= 10 ? 'bg-green-100 text-green-700' :
                          grade >= 8 ? 'bg-yellow-100 text-yellow-700' :
                          grade > 0 ? 'bg-red-100 text-red-700' :
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {grade > 0 ? `${grade}/20` : '--'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Summary Footer */}
      {students.length > 0 && (
        <div className="mt-6 bg-gray-50 rounded-xl p-6 border border-gray-200">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
            <div>
              <div className="text-2xl font-bold text-gray-900">{students.length}</div>
              <div className="text-sm text-gray-600">Étudiant{students.length !== 1 ? 's' : ''} inscrit{students.length !== 1 ? 's' : ''}</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-green-600">{stats.avgAttendance}%</div>
              <div className="text-sm text-gray-600">Taux d'assiduité moyen</div>
            </div>
            <div>
              <div className="text-2xl font-bold text-purple-600">{stats.avgGrade}/20</div>
              <div className="text-sm text-gray-600">Moyenne générale du groupe</div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherGroupDetails;
