import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthProvider';
import {
  User,
  Mail,
  Phone,
  Calendar,
  BookOpen,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Award,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  FileText,
  BarChart3,
  Download
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import Breadcrumb from '../../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherStudentProfile = () => {
  const { studentId } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const [student, setStudent] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [grades, setGrades] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    if (studentId) {
      loadStudentData();
    }
  }, [studentId]);

  const loadStudentData = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');

      // Load student basic info
      const studentRes = await axios.get(
        `${API_URL}/api/students/${studentId}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      setStudent(studentRes.data);

      // Load attendance history
      try {
        const attendanceRes = await axios.get(
          `${API_URL}/api/attendance/student/${studentRes.data.user_id}`,
          { headers: { 'Authorization': `Bearer ${token}` } }
        );
        setAttendance(attendanceRes.data.records || []);
      } catch (err) {
        console.warn('Could not load attendance:', err.message);
      }

      // Load grades
      try {
        const gradesRes = await axios.get(
          `${API_URL}/api/grades/student/${studentId}`,
          { headers: { 'Authorization': `Bearer ${token}` } }
        );
        setGrades(gradesRes.data || []);
      } catch (err) {
        console.warn('Could not load grades:', err.message);
      }

    } catch (err) {
      console.error('Error loading student data:', err);
      setError('Erreur lors du chargement des données de l\'étudiant');
      toast.error('Impossible de charger les données');
    } finally {
      setLoading(false);
    }
  };

  const calculateAttendanceStats = () => {
    if (attendance.length === 0) return { rate: 0, present: 0, absent: 0, late: 0, excused: 0, total: 0 };

    const present = attendance.filter(a => a.status === 'present').length;
    const absent = attendance.filter(a => a.status === 'absent').length;
    const late = attendance.filter(a => a.status === 'late').length;
    const excused = attendance.filter(a => a.status === 'excused').length;
    const total = attendance.length;
    const rate = ((present + excused) / total * 100).toFixed(1);

    return { rate, present, absent, late, excused, total };
  };

  const calculateGradeStats = () => {
    if (grades.length === 0) return { average: 0, highest: 0, lowest: 0, total: 0 };

    const gradeValues = grades.filter(g => g.grade !== null).map(g => parseFloat(g.grade));
    if (gradeValues.length === 0) return { average: 0, highest: 0, lowest: 0, total: 0 };

    const average = (gradeValues.reduce((sum, g) => sum + g, 0) / gradeValues.length).toFixed(2);
    const highest = Math.max(...gradeValues).toFixed(2);
    const lowest = Math.min(...gradeValues).toFixed(2);

    return { average, highest, lowest, total: gradeValues.length };
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'present': return <CheckCircle className="w-4 h-4 text-green-600" />;
      case 'absent': return <XCircle className="w-4 h-4 text-red-600" />;
      case 'late': return <Clock className="w-4 h-4 text-yellow-600" />;
      case 'excused': return <AlertCircle className="w-4 h-4 text-blue-600" />;
      default: return null;
    }
  };

  const getStatusBadge = (status) => {
    const colors = {
      present: 'bg-green-100 text-green-700 border-green-300',
      absent: 'bg-red-100 text-red-700 border-red-300',
      late: 'bg-yellow-100 text-yellow-700 border-yellow-300',
      excused: 'bg-blue-100 text-blue-700 border-blue-300'
    };
    return colors[status] || 'bg-gray-100 text-gray-700 border-gray-300';
  };

  const getGradeColor = (grade) => {
    if (grade >= 16) return 'text-green-600 font-bold';
    if (grade >= 14) return 'text-blue-600 font-semibold';
    if (grade >= 10) return 'text-gray-700';
    return 'text-red-600 font-semibold';
  };

  // Export functions
  const exportAttendanceCSV = () => {
    if (!student || attendance.length === 0) {
      toast.error('Aucune donnée à exporter');
      return;
    }

    const headers = ['Date', 'Cours', 'Horaire', 'Statut', 'Remarques'];
    const rows = attendance.map(record => [
      record.session_date || 'N/A',
      record.course_name || 'N/A',
      `${record.start_time || ''} - ${record.end_time || ''}`,
      record.status || 'N/A',
      record.notes || ''
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `presences_${student.first_name}_${student.last_name}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success('Fichier CSV téléchargé avec succès');
  };

  const exportGradesCSV = () => {
    if (!student || grades.length === 0) {
      toast.error('Aucune donnée à exporter');
      return;
    }

    const headers = ['Date', 'Cours', 'Type', 'Note', 'Note Max', 'Coefficient'];
    const rows = grades.map(grade => [
      grade.graded_at ? new Date(grade.graded_at).toLocaleDateString('fr-FR') : 'N/A',
      grade.course_name || 'N/A',
      grade.grade_type || 'N/A',
      grade.score || '0',
      grade.max_score || '20',
      grade.weight || '1'
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
    ].join('\n');

    const blob = new Blob(['\ufeff' + csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `notes_${student.first_name}_${student.last_name}_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    toast.success('Fichier CSV téléchargé avec succès');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement du profil étudiant...</p>
        </div>
      </div>
    );
  }

  if (error || !student) {
    return (
      <div className="p-6">
        <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
            <p className="text-red-700">{error || 'Étudiant non trouvé'}</p>
          </div>
        </div>
        <button
          onClick={() => navigate(-1)}
          className="mt-4 flex items-center gap-2 px-4 py-2 bg-gray-100 hover:bg-gray-200 rounded-lg transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour
        </button>
      </div>
    );
  }

  const attendanceStats = calculateAttendanceStats();
  const gradeStats = calculateGradeStats();

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb />
      
      {/* Header with Back Button */}
      <div className="mb-6">
        <button
          onClick={() => navigate(-1)}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 mb-4 transition"
        >
          <ArrowLeft className="w-4 h-4" />
          Retour
        </button>
        <h1 className="text-3xl font-bold text-gray-900">Profil Étudiant</h1>
      </div>

      {/* Student Info Card */}
      <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-500 to-purple-600 rounded-full flex items-center justify-center text-white text-2xl font-bold">
              {student.first_name?.[0]}{student.last_name?.[0]}
            </div>
            <div>
              <h2 className="text-2xl font-bold text-gray-900">
                {student.first_name} {student.last_name}
              </h2>
              <p className="text-gray-600 flex items-center gap-2 mt-1">
                <User className="w-4 h-4" />
                {student.student_number}
              </p>
            </div>
          </div>

          <div className="text-right">
            <div className="flex items-center gap-2 text-gray-600 mb-2">
              <Mail className="w-4 h-4" />
              {student.email}
            </div>
            {student.phone && (
              <div className="flex items-center gap-2 text-gray-600">
                <Phone className="w-4 h-4" />
                {student.phone}
              </div>
            )}
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mt-6 pt-6 border-t">
          <div className="bg-blue-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-blue-600">
              {attendanceStats.rate}%
            </div>
            <div className="text-sm text-gray-600 mt-1">Taux de présence</div>
          </div>
          
          <div className="bg-green-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-green-600">
              {gradeStats.average}
            </div>
            <div className="text-sm text-gray-600 mt-1">Moyenne générale</div>
          </div>
          
          <div className="bg-purple-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-purple-600">
              {attendanceStats.total}
            </div>
            <div className="text-sm text-gray-600 mt-1">Séances suivies</div>
          </div>
          
          <div className="bg-orange-50 rounded-lg p-4 text-center">
            <div className="text-3xl font-bold text-orange-600">
              {gradeStats.total}
            </div>
            <div className="text-sm text-gray-600 mt-1">Notes enregistrées</div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <div className="bg-white rounded-lg shadow mb-6">
        <div className="border-b border-gray-200">
          <nav className="flex -mb-px">
            <button
              onClick={() => setActiveTab('overview')}
              className={`px-6 py-3 border-b-2 font-medium text-sm transition ${
                activeTab === 'overview'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4" />
                Vue d'ensemble
              </div>
            </button>
            <button
              onClick={() => setActiveTab('attendance')}
              className={`px-6 py-3 border-b-2 font-medium text-sm transition ${
                activeTab === 'attendance'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Calendar className="w-4 h-4" />
                Historique présences ({attendanceStats.total})
              </div>
            </button>
            <button
              onClick={() => setActiveTab('grades')}
              className={`px-6 py-3 border-b-2 font-medium text-sm transition ${
                activeTab === 'grades'
                  ? 'border-blue-500 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
              }`}
            >
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4" />
                Notes ({gradeStats.total})
              </div>
            </button>
          </nav>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === 'overview' && (
        <div className="space-y-6">
          {/* Attendance Overview */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Calendar className="w-5 h-5" />
              Résumé des présences
            </h3>
            
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="border-l-4 border-green-500 pl-4">
                <div className="text-2xl font-bold text-green-600">{attendanceStats.present}</div>
                <div className="text-sm text-gray-600">Présent</div>
              </div>
              <div className="border-l-4 border-red-500 pl-4">
                <div className="text-2xl font-bold text-red-600">{attendanceStats.absent}</div>
                <div className="text-sm text-gray-600">Absent</div>
              </div>
              <div className="border-l-4 border-yellow-500 pl-4">
                <div className="text-2xl font-bold text-yellow-600">{attendanceStats.late}</div>
                <div className="text-sm text-gray-600">Retard</div>
              </div>
              <div className="border-l-4 border-blue-500 pl-4">
                <div className="text-2xl font-bold text-blue-600">{attendanceStats.excused}</div>
                <div className="text-sm text-gray-600">Excusé</div>
              </div>
            </div>

            {attendanceStats.rate < 75 && (
              <div className="mt-4 bg-red-50 border-l-4 border-red-400 p-4 rounded">
                <div className="flex items-center">
                  <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
                  <div>
                    <p className="font-semibold text-red-800">Attention</p>
                    <p className="text-sm text-red-700">
                      Le taux de présence est inférieur à 75%. L'étudiant risque l'élimination.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Grades Overview */}
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <Award className="w-5 h-5" />
              Résumé des notes
            </h3>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Moyenne</div>
                    <div className="text-3xl font-bold text-green-700">{gradeStats.average}</div>
                  </div>
                  <TrendingUp className="w-8 h-8 text-green-500" />
                </div>
              </div>
              
              <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Note maximale</div>
                    <div className="text-3xl font-bold text-blue-700">{gradeStats.highest}</div>
                  </div>
                  <Award className="w-8 h-8 text-blue-500" />
                </div>
              </div>
              
              <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-lg p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm text-gray-600 mb-1">Note minimale</div>
                    <div className="text-3xl font-bold text-orange-700">{gradeStats.lowest}</div>
                  </div>
                  <TrendingDown className="w-8 h-8 text-orange-500" />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === 'attendance' && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Historique des présences</h3>
              <button 
                onClick={exportAttendanceCSV}
                className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition"
              >
                <Download className="w-4 h-4" />
                Exporter
              </button>
            </div>
            
            {attendance.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Calendar className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                <p>Aucun enregistrement de présence</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Date</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Cours</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Horaire</th>
                      <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">Statut</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Remarques</th>
                    </tr>
                  </thead>
                  <tbody>
                    {attendance.slice(0, 50).map((record, index) => (
                      <tr key={index} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm">
                          {new Date(record.session_date).toLocaleDateString('fr-FR')}
                        </td>
                        <td className="py-3 px-4 text-sm font-medium">
                          {record.course_name || 'N/A'}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">
                          {record.start_time && record.end_time
                            ? `${record.start_time.substring(0, 5)} - ${record.end_time.substring(0, 5)}`
                            : '-'}
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-center gap-2">
                            <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-medium border ${getStatusBadge(record.status)}`}>
                              {getStatusIcon(record.status)}
                              {record.status === 'present' ? 'Présent' :
                               record.status === 'absent' ? 'Absent' :
                               record.status === 'late' ? 'Retard' : 'Excusé'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">
                          {record.remarks || record.notes || '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {activeTab === 'grades' && (
        <div className="bg-white rounded-lg shadow">
          <div className="p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-semibold text-gray-900">Historique des notes</h3>
              <button 
                onClick={exportGradesCSV}
                className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition"
              >
                <Download className="w-4 h-4" />
                Exporter
              </button>
            </div>
            
            {grades.length === 0 ? (
              <div className="text-center py-12 text-gray-500">
                <Award className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                <p>Aucune note enregistrée</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-gray-200">
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Matière</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Type d'évaluation</th>
                      <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">Note</th>
                      <th className="text-center py-3 px-4 text-sm font-semibold text-gray-700">Coefficient</th>
                      <th className="text-left py-3 px-4 text-sm font-semibold text-gray-700">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {grades.map((grade, index) => (
                      <tr key={index} className="border-b border-gray-100 hover:bg-gray-50">
                        <td className="py-3 px-4 text-sm font-medium">
                          {grade.subject_name || grade.course_name || 'N/A'}
                        </td>
                        <td className="py-3 px-4 text-sm">
                          {grade.exam_type || grade.evaluation_type || 'Contrôle'}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span className={`text-lg font-bold ${getGradeColor(grade.grade)}`}>
                            {grade.grade !== null ? `${grade.grade}/20` : '-'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-center text-sm">
                          {grade.coefficient || 1}
                        </td>
                        <td className="py-3 px-4 text-sm text-gray-600">
                          {grade.date ? new Date(grade.date).toLocaleDateString('fr-FR') : '-'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherStudentProfile;
