import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useLocation } from 'react-router-dom';
import { 
  ClipboardCheck, Users, Calendar, AlertCircle, CheckCircle, X, Clock, 
  Save, RefreshCw, Download, Filter 
} from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherAttendance = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(location.state?.courseId || '');
  const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
  const [students, setStudents] = useState([]);
  const [attendance, setAttendance] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);

  useEffect(() => {
    if (user?.id) {
      fetchTeacherCourses();
    }
  }, [user]);

  useEffect(() => {
    if (selectedCourse) {
      fetchCourseStudents();
    }
  }, [selectedCourse]);

  const fetchTeacherCourses = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const teacherId = teacherRes.data.id;
      const response = await axios.get(`${API_URL}/api/courses/teacher/${teacherId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      setCourses(response.data || []);
    } catch (err) {
      console.error('Error fetching courses:', err);
      setError('Erreur lors du chargement des cours');
    }
  };

  const fetchCourseStudents = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');
      
      const response = await axios.get(`${API_URL}/api/courses/${selectedCourse}/students`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      setStudents(response.data || []);
      
      // Initialize attendance state
      const initialAttendance = {};
      response.data.forEach(student => {
        initialAttendance[student.student_id] = 'present';
      });
      setAttendance(initialAttendance);
    } catch (err) {
      console.error('Error fetching students:', err);
      setError('Erreur lors du chargement des étudiants');
    } finally {
      setLoading(false);
    }
  };

  const handleAttendanceChange = (studentId, status) => {
    setAttendance(prev => ({
      ...prev,
      [studentId]: status
    }));
  };

  const handleMarkAllPresent = () => {
    const allPresent = {};
    students.forEach(student => {
      allPresent[student.student_id] = 'present';
    });
    setAttendance(allPresent);
  };

  const handleSaveAttendance = async () => {
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);
      const token = localStorage.getItem('accessToken');

      const attendanceRecords = students.map(student => ({
        student_id: student.student_id,
        course_id: selectedCourse,
        session_date: selectedDate,
        status: attendance[student.student_id] || 'present',
        recorded_by: user.id
      }));

      await axios.post(`${API_URL}/api/attendance/bulk`, {
        course_id: selectedCourse,
        date: selectedDate,
        attendance_records: attendanceRecords
      }, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      setSuccess(`Présence enregistrée pour ${students.length} étudiants`);
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error saving attendance:', err);
      setError('Erreur lors de l\'enregistrement de la présence');
    } finally {
      setSaving(false);
    }
  };

  const getStatusColor = (status) => {
    switch (status) {
      case 'present': return 'bg-green-100 text-green-700 border-green-300';
      case 'absent': return 'bg-red-100 text-red-700 border-red-300';
      case 'late': return 'bg-yellow-100 text-yellow-700 border-yellow-300';
      case 'excused': return 'bg-blue-100 text-blue-700 border-blue-300';
      default: return 'bg-gray-100 text-gray-700 border-gray-300';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'present': return <CheckCircle size={16} />;
      case 'absent': return <X size={16} />;
      case 'late': return <Clock size={16} />;
      case 'excused': return <AlertCircle size={16} />;
      default: return <CheckCircle size={16} />;
    }
  };

  const stats = {
    present: Object.values(attendance).filter(s => s === 'present').length,
    absent: Object.values(attendance).filter(s => s === 'absent').length,
    late: Object.values(attendance).filter(s => s === 'late').length,
    excused: Object.values(attendance).filter(s => s === 'excused').length
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Gestion des Présences</h1>
        <p className="text-gray-600">Marquez la présence de vos étudiants</p>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl shadow-md p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="inline w-4 h-4 mr-1" />
              Cours
            </label>
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              <option value="">Sélectionner un cours</option>
              {courses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.code} - {course.name || course.code}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <Calendar className="inline w-4 h-4 mr-1" />
              Date
            </label>
            <input
              type="date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="flex items-end">
            <button
              onClick={handleMarkAllPresent}
              disabled={!selectedCourse || students.length === 0}
              className="w-full px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              <CheckCircle className="inline w-4 h-4 mr-2" />
              Tous présents
            </button>
          </div>
        </div>
      </div>

      {/* Messages */}
      {error && (
        <div className="mb-4 bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-red-800">{error}</p>
          </div>
        </div>
      )}

      {success && (
        <div className="mb-4 bg-green-50 border-l-4 border-green-400 p-4 rounded-lg">
          <div className="flex items-center">
            <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
            <p className="text-green-800">{success}</p>
          </div>
        </div>
      )}

      {/* Statistics */}
      {selectedCourse && students.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <div className="bg-green-50 rounded-xl p-4 border border-green-200">
            <div className="flex items-center justify-between">
              <CheckCircle className="text-green-600" size={24} />
              <span className="text-2xl font-bold text-green-700">{stats.present}</span>
            </div>
            <p className="text-sm text-green-600 mt-1">Présents</p>
          </div>

          <div className="bg-red-50 rounded-xl p-4 border border-red-200">
            <div className="flex items-center justify-between">
              <X className="text-red-600" size={24} />
              <span className="text-2xl font-bold text-red-700">{stats.absent}</span>
            </div>
            <p className="text-sm text-red-600 mt-1">Absents</p>
          </div>

          <div className="bg-yellow-50 rounded-xl p-4 border border-yellow-200">
            <div className="flex items-center justify-between">
              <Clock className="text-yellow-600" size={24} />
              <span className="text-2xl font-bold text-yellow-700">{stats.late}</span>
            </div>
            <p className="text-sm text-yellow-600 mt-1">Retards</p>
          </div>

          <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
            <div className="flex items-center justify-between">
              <AlertCircle className="text-blue-600" size={24} />
              <span className="text-2xl font-bold text-blue-700">{stats.excused}</span>
            </div>
            <p className="text-sm text-blue-600 mt-1">Excusés</p>
          </div>
        </div>
      )}

      {/* Students List */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      ) : selectedCourse && students.length > 0 ? (
        <div className="bg-white rounded-xl shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    #
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Étudiant
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Numéro
                  </th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Groupe
                  </th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Absences
                  </th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase tracking-wider">
                    Statut
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {students.map((student, index) => (
                  <tr key={student.student_id} className="hover:bg-gray-50 transition-colors">
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {index + 1}
                    </td>
                    <td className="px-6 py-4">
                      <div>
                        <div className="text-sm font-medium text-gray-900">
                          {student.first_name} {student.last_name}
                        </div>
                        <div className="text-sm text-gray-500">{student.email}</div>
                      </div>
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {student.student_number}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-600">
                      {student.group_name || 'N/A'}
                    </td>
                    <td className="px-6 py-4 text-center">
                      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                        student.absences > 3 ? 'bg-red-100 text-red-700' : 'bg-gray-100 text-gray-700'
                      }`}>
                        {student.absences || 0}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex justify-center gap-2">
                        {['present', 'absent', 'late', 'excused'].map(status => (
                          <button
                            key={status}
                            onClick={() => handleAttendanceChange(student.student_id, status)}
                            className={`px-3 py-2 rounded-lg border-2 transition-all ${
                              attendance[student.student_id] === status
                                ? getStatusColor(status)
                                : 'bg-white text-gray-400 border-gray-200 hover:border-gray-300'
                            }`}
                            title={status}
                          >
                            {getStatusIcon(status)}
                          </button>
                        ))}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Save Button */}
          <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-200">
            <button
              onClick={fetchCourseStudents}
              className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <RefreshCw className="inline w-4 h-4 mr-2" />
              Réinitialiser
            </button>
            <button
              onClick={handleSaveAttendance}
              disabled={saving}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed"
            >
              {saving ? (
                <>
                  <RefreshCw className="inline w-4 h-4 mr-2 animate-spin" />
                  Enregistrement...
                </>
              ) : (
                <>
                  <Save className="inline w-4 h-4 mr-2" />
                  Enregistrer la présence
                </>
              )}
            </button>
          </div>
        </div>
      ) : selectedCourse ? (
        <div className="text-center py-12 bg-white rounded-xl shadow-md">
          <Users size={64} className="mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg">Aucun étudiant inscrit à ce cours</p>
        </div>
      ) : (
        <div className="text-center py-12 bg-white rounded-xl shadow-md">
          <ClipboardCheck size={64} className="mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">Sélectionnez un cours pour commencer</p>
          <p className="text-gray-500 text-sm">Choisissez un cours et une date pour marquer la présence</p>
        </div>
      )}
    </div>
  );
};

export default TeacherAttendance;
