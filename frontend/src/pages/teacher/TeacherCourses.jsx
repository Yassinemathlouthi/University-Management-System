import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useNavigate } from 'react-router-dom';
import { 
  BookOpen, Users, Calendar, ClipboardCheck, Award, FileText, 
  Clock, MapPin, AlertCircle, RefreshCw, Plus 
} from 'lucide-react';
import axios from 'axios';
import Breadcrumb from '../../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherCourses = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (user?.id) {
      fetchCourses();
    }
  }, [user]);

  const fetchCourses = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');
      
      // Get teacher record using user_id
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const teacherId = teacherRes.data.id;
      
      if (!teacherId) {
        throw new Error('Teacher record not found. Please contact administrator.');
      }

      // Get teacher's sessions from schedule
      const sessionsResponse = await axios.get(
        `${API_URL}/api/schedules/admin/sessions?teacher=${teacherId}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      const sessions = sessionsResponse.data || [];
      
      // Group sessions by subject (course)
      const courseMap = new Map();
      
      sessions.forEach(session => {
        if (!courseMap.has(session.subject_id)) {
          courseMap.set(session.subject_id, {
            id: session.subject_id,
            name: session.subject_name,
            code: session.subject_code,
            groups: new Set(),
            group_names: [],
            sessions: [],
            student_count: 0,
            session_count: 0
          });
        }
        
        const course = courseMap.get(session.subject_id);
        course.groups.add(session.group_id);
        if (!course.group_names.includes(session.group_name)) {
          course.group_names.push(session.group_name);
        }
        course.sessions.push(session);
        course.session_count++;
      });
      
      // Get student counts for each course's groups
      const coursesArray = [];
      for (const [courseId, course] of courseMap) {
        let totalStudents = 0;
        
        for (const groupId of course.groups) {
          try {
            const studentsRes = await axios.get(
              `${API_URL}/api/groupes/${groupId}/students`,
              { headers: { 'Authorization': `Bearer ${token}` } }
            );
            totalStudents += studentsRes.data?.length || 0;
          } catch (err) {
            console.error(`Error fetching students for group ${groupId}:`, err);
          }
        }
        
        course.student_count = totalStudents;
        course.groups = Array.from(course.groups);
        
        coursesArray.push(course);
      }
      
      setCourses(coursesArray);
    } catch (err) {
      console.error('Error fetching courses:', err);
      setError('Erreur lors du chargement des cours');
    } finally {
      setLoading(false);
    }
  };

  const handleTakeAttendance = (courseId) => {
    navigate('/teacher/attendance', { state: { courseId } });
  };

  const handleManageGrades = (courseId) => {
    navigate('/teacher/grades', { state: { courseId } });
  };

  const handleViewStudents = (courseId) => {
    navigate(`/teacher/courses/${courseId}/students`);
  };

  const handleCreateExam = (courseId) => {
    navigate('/teacher/exams', { state: { courseId } });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6">
      <Breadcrumb />
      
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Mes Cours</h1>
            <p className="text-gray-600 mt-1">Gérez vos cours et suivez vos étudiants</p>
          </div>
          <button
            onClick={fetchCourses}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser
          </button>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-red-800">{error}</p>
          </div>
        </div>
      )}

      {/* Course Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white rounded-xl p-6 shadow-md border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <BookOpen className="text-blue-600" size={32} />
            <span className="text-3xl font-bold text-gray-900">{courses.length}</span>
          </div>
          <p className="text-sm text-gray-600">Cours Total</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-md border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <Users className="text-green-600" size={32} />
            <span className="text-3xl font-bold text-gray-900">
              {courses.reduce((sum, c) => sum + (c.student_count || 0), 0)}
            </span>
          </div>
          <p className="text-sm text-gray-600">Étudiants Total</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-md border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <Award className="text-purple-600" size={32} />
            <span className="text-3xl font-bold text-gray-900">
              {courses.filter(c => c.class_average).length > 0
                ? (courses.filter(c => c.class_average).reduce((sum, c) => sum + parseFloat(c.class_average), 0) / 
                   courses.filter(c => c.class_average).length).toFixed(1)
                : '0'}
            </span>
          </div>
          <p className="text-sm text-gray-600">Moyenne Générale</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-md border border-gray-100">
          <div className="flex items-center justify-between mb-2">
            <FileText className="text-orange-600" size={32} />
            <span className="text-3xl font-bold text-gray-900">
              {courses.filter(c => c.academic_year === '2025-2026').length}
            </span>
          </div>
          <p className="text-sm text-gray-600">Cours Actifs</p>
        </div>
      </div>

      {/* Courses List */}
      {courses.length === 0 ? (
        <div className="text-center py-12 bg-white rounded-xl shadow-md">
          <BookOpen size={64} className="mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">Aucun cours assigné</p>
          <p className="text-gray-500 text-sm">Vos cours apparaîtront ici une fois assignés par l'administration</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6">
          {courses.map((course) => (
            <div 
              key={course.id} 
              className="bg-white rounded-xl shadow-md hover:shadow-xl transition-all border border-gray-100 overflow-hidden"
            >
              <div className="p-6">
                {/* Course Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <div className="p-2 bg-blue-100 rounded-lg">
                        <BookOpen className="text-blue-600" size={24} />
                      </div>
                      <div>
                        <h3 className="text-xl font-bold text-gray-900">{course.name || course.code}</h3>
                        <p className="text-sm text-gray-600">Code: {course.code}</p>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-2">
                    <span className="px-3 py-1 bg-green-100 text-green-700 rounded-full text-xs font-semibold">
                      Actif
                    </span>
                    <span className="text-sm text-gray-600">{course.semester || 'S1'} - {course.academic_year || '2025-2026'}</span>
                  </div>
                </div>

                {/* Course Info Grid */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6 pb-6 border-b border-gray-100">
                  <div className="flex items-center gap-2">
                    <Users className="text-gray-400" size={18} />
                    <div>
                      <p className="text-xs text-gray-500">Étudiants</p>
                      <p className="text-lg font-semibold text-gray-900">{course.student_count || 0}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Award className="text-gray-400" size={18} />
                    <div>
                      <p className="text-xs text-gray-500">Moyenne Classe</p>
                      <p className="text-lg font-semibold text-gray-900">
                        {course.class_average ? parseFloat(course.class_average).toFixed(1) : '--'}/20
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="text-gray-400" size={18} />
                    <div>
                      <p className="text-xs text-gray-500">Heures/Semaine</p>
                      <p className="text-lg font-semibold text-gray-900">{course.hours_per_week || 3}h</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <FileText className="text-gray-400" size={18} />
                    <div>
                      <p className="text-xs text-gray-500">Crédits</p>
                      <p className="text-lg font-semibold text-gray-900">{course.credits || 3}</p>
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                  <button
                    onClick={() => handleViewStudents(course.id)}
                    className="flex items-center justify-center gap-2 px-4 py-3 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors"
                  >
                    <Users size={18} />
                    <span className="text-sm font-medium">Étudiants</span>
                  </button>
                  <button
                    onClick={() => handleTakeAttendance(course.id)}
                    className="flex items-center justify-center gap-2 px-4 py-3 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 transition-colors"
                  >
                    <ClipboardCheck size={18} />
                    <span className="text-sm font-medium">Présence</span>
                  </button>
                  <button
                    onClick={() => handleManageGrades(course.id)}
                    className="flex items-center justify-center gap-2 px-4 py-3 bg-purple-50 text-purple-700 rounded-lg hover:bg-purple-100 transition-colors"
                  >
                    <Award size={18} />
                    <span className="text-sm font-medium">Notes</span>
                  </button>
                  <button
                    onClick={() => handleCreateExam(course.id)}
                    className="flex items-center justify-center gap-2 px-4 py-3 bg-orange-50 text-orange-700 rounded-lg hover:bg-orange-100 transition-colors"
                  >
                    <FileText size={18} />
                    <span className="text-sm font-medium">Examen</span>
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default TeacherCourses;
