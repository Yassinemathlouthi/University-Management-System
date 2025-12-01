import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useLocation } from 'react-router-dom';
import { 
  Award, BookOpen, Users, AlertCircle, CheckCircle, Save, Plus,
  RefreshCw, TrendingUp, BarChart3, Edit, Trash2
} from 'lucide-react';
import axios from 'axios';
import Breadcrumb from '../../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherGrades = () => {
  const { user } = useAuth();
  const location = useLocation();
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState(location.state?.courseId || '');
  const [exams, setExams] = useState([]);
  const [selectedExam, setSelectedExam] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  const [students, setStudents] = useState([]);
  const [grades, setGrades] = useState({});
  const [assessmentType, setAssessmentType] = useState('DS');
  const [maxScore, setMaxScore] = useState(20);
  const [weight, setWeight] = useState(1);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [showAddAssessment, setShowAddAssessment] = useState(false);

  useEffect(() => {
    if (user?.id) {
      fetchTeacherCourses();
    }
  }, [user]);

  useEffect(() => {
    if (selectedCourse) {
      fetchPastExams();
    } else {
      setExams([]);
      setSelectedExam('');
      setSelectedGroup('');
      setStudents([]);
    }
  }, [selectedCourse]);
  
  useEffect(() => {
    if (selectedExam) {
      const exam = exams.find(e => e.id === selectedExam);
      if (exam?.group_id) {
        setSelectedGroup(exam.group_id);
        fetchGroupStudents(exam.group_id);
        fetchCourseGrades();
      }
    } else {
      setStudents([]);
      setGrades({});
    }
  }, [selectedExam]);
  
  const fetchPastExams = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const teacherId = teacherRes.data.id;
      const response = await axios.get(`${API_URL}/api/exams/teacher/${teacherId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      // Filter past exams for selected course (selectedCourse is course UUID)
      const now = new Date();
      const pastExams = (response.data || []).filter(exam => {
        const examDate = new Date(exam.exam_date);
        return examDate < now && exam.course_id === selectedCourse;
      });
      
      setExams(pastExams);
    } catch (err) {
      console.error('Error fetching exams:', err);
    }
  };
  
  const fetchGroupStudents = async (groupId) => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      
      const response = await axios.get(`${API_URL}/api/groupes/${groupId}/students`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      setStudents(response.data || []);
    } catch (err) {
      console.error('Error fetching students:', err);
      setError('Erreur lors du chargement des étudiants');
    } finally {
      setLoading(false);
    }
  };

  const fetchTeacherCourses = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      console.log('Fetching courses for user:', user.id);
      
      // Get teacher record
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const teacherId = teacherRes.data.id;
      console.log('Teacher ID:', teacherId);
      
      // Get teacher's courses from courses table
      const coursesResponse = await axios.get(
        `${API_URL}/api/courses/teacher/${teacherId}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      const teacherCourses = coursesResponse.data || [];
      console.log('Found courses:', teacherCourses.length);
      
      if (teacherCourses.length === 0) {
        console.warn('No courses found for teacher');
        setError('Aucun cours trouvé. Contactez l\'administration.');
        setCourses([]);
        return;
      }
      
      // For each course, get the groups from schedule sessions
      const coursesWithGroups = await Promise.all(
        teacherCourses.map(async (course) => {
          try {
            // Get sessions for this course/subject to find groups
            const sessionsResponse = await axios.get(
              `${API_URL}/api/schedules/admin/sessions?teacher=${user.id}`,
              { headers: { 'Authorization': `Bearer ${token}` } }
            );
            
            const sessions = sessionsResponse.data || [];
            
            // Filter sessions for this specific subject
            const coursesSessions = sessions.filter(s => s.subject_id === course.subject_id);
            
            // Extract unique groups
            const groupsMap = new Map();
            coursesSessions.forEach(session => {
              if (session.group_id && session.group_name && !groupsMap.has(session.group_id)) {
                groupsMap.set(session.group_id, {
                  id: session.group_id,
                  name: session.group_name,
                  code: session.group_code
                });
              }
            });
            
            return {
              id: course.id,
              name: course.subject_name,
              code: course.code || course.subject_code,
              subject_id: course.subject_id,
              groups: Array.from(groupsMap.values())
            };
          } catch (err) {
            console.error(`Error fetching groups for course ${course.id}:`, err);
            return {
              id: course.id,
              name: course.subject_name,
              code: course.code || course.subject_code,
              subject_id: course.subject_id,
              groups: []
            };
          }
        })
      );
      
      console.log('Courses with groups:', coursesWithGroups);
      setCourses(coursesWithGroups);
      
    } catch (err) {
      console.error('Error fetching courses:', err);
      console.error('Error details:', err.response?.data);
      setError('Erreur lors du chargement des cours: ' + (err.response?.data?.message || err.message));
      setCourses([]);
    }
  };

  const fetchCourseStudents = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      
      const response = await axios.get(`${API_URL}/api/courses/${selectedCourse}/students`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      setStudents(response.data || []);
    } catch (err) {
      console.error('Error fetching students:', err);
      setError('Erreur lors du chargement des étudiants');
    } finally {
      setLoading(false);
    }
  };

  const fetchCourseGrades = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/grades/course/${selectedCourse}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      // Organize grades by student
      const gradesMap = {};
      response.data.forEach(grade => {
        if (!gradesMap[grade.student_id]) {
          gradesMap[grade.student_id] = [];
        }
        gradesMap[grade.student_id].push(grade);
      });
      
      setGrades(gradesMap);
    } catch (err) {
      console.error('Error fetching grades:', err);
    }
  };

  const handleGradeChange = (studentId, value) => {
    setGrades(prev => ({
      ...prev,
      [studentId]: [{
        ...((prev[studentId] && prev[studentId][0]) || {}),
        score: value,
        student_id: studentId
      }]
    }));
  };

  const handleSaveGrades = async () => {
    if (!selectedExam) {
      setError('Veuillez sélectionner un examen');
      return;
    }
    
    try {
      setSaving(true);
      setError(null);
      setSuccess(null);
      const token = localStorage.getItem('accessToken');
      
      const exam = exams.find(e => e.id === selectedExam);
      const examMaxScore = exam?.max_score || 20;

      const gradeRecords = students.map(student => {
        const score = grades[student.student_id]?.[0]?.score;
        if (!score || isNaN(score)) return null;

        return {
          student_id: student.student_id,
          course_id: selectedCourse,
          exam_id: selectedExam,
          grade_type: exam.exam_type || 'Exam',
          score: parseFloat(score),
          max_score: examMaxScore,
          weight: exam.weight || 1,
          graded_by: user.id
        };
      }).filter(Boolean);

      if (gradeRecords.length === 0) {
        setError('Aucune note à enregistrer');
        return;
      }

      await axios.post(`${API_URL}/api/grades/bulk`, {
        grades: gradeRecords
      }, {
        headers: { 'Authorization': `Bearer ${token}` }
      });

      setSuccess(`${gradeRecords.length} notes enregistrées avec succès`);
      setTimeout(() => setSuccess(null), 3000);
      fetchCourseGrades();
    } catch (err) {
      console.error('Error saving grades:', err);
      setError('Erreur lors de l\'enregistrement des notes');
    } finally {
      setSaving(false);
    }
  };

  const calculateAverage = (studentId) => {
    const studentGrades = grades[studentId] || [];
    if (studentGrades.length === 0) return '--';
    
    const totalWeight = studentGrades.reduce((sum, g) => sum + (g.weight || 1), 0);
    const weightedSum = studentGrades.reduce((sum, g) => 
      sum + ((g.score / g.max_score) * 20 * (g.weight || 1)), 0
    );
    
    return (weightedSum / totalWeight).toFixed(2);
  };

  const calculateClassStats = () => {
    const averages = students.map(s => {
      const avg = calculateAverage(s.student_id);
      return avg !== '--' ? parseFloat(avg) : null;
    }).filter(v => v !== null);

    if (averages.length === 0) {
      return { average: 0, highest: 0, lowest: 0, passRate: 0 };
    }

    return {
      average: (averages.reduce((sum, v) => sum + v, 0) / averages.length).toFixed(2),
      highest: Math.max(...averages).toFixed(2),
      lowest: Math.min(...averages).toFixed(2),
      passRate: ((averages.filter(v => v >= 10).length / averages.length) * 100).toFixed(0)
    };
  };

  const stats = calculateClassStats();

  return (
    <div className="p-6">
      <Breadcrumb />
      
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Gestion des Notes</h1>
        <p className="text-gray-600">Saisissez et gérez les notes de vos étudiants</p>
      </div>

      {/* Course & Exam Selection */}
      <div className="bg-white rounded-xl shadow-md p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              <BookOpen className="inline w-4 h-4 mr-1" />
              Cours *
            </label>
            <select
              value={selectedCourse}
              onChange={(e) => {
                setSelectedCourse(e.target.value);
                setSelectedExam('');
              }}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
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
              Examen (passé) *
            </label>
            <select
              value={selectedExam}
              onChange={(e) => setSelectedExam(e.target.value)}
              disabled={!selectedCourse || exams.length === 0}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
            >
              <option value="">Sélectionner un examen</option>
              {exams.map(exam => (
                <option key={exam.id} value={exam.id}>
                  {exam.exam_type} - {new Date(exam.exam_date).toLocaleDateString('fr-FR')} - {exam.group_name || 'Tous les groupes'}
                </option>
              ))}
            </select>
            {selectedCourse && exams.length === 0 && (
              <p className="text-sm text-amber-600 mt-1">Aucun examen passé pour ce cours</p>
            )}
          </div>
        </div>
        
        {selectedExam && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
              <div className="text-sm text-blue-800">
                <p className="font-medium mb-1">Examen sélectionné</p>
                <p>Les notes seront liées à cet examen. Note max: {exams.find(e => e.id === selectedExam)?.max_score || 20}</p>
              </div>
            </div>
          </div>
        )}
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
          <div className="bg-blue-50 rounded-xl p-4 border border-blue-200">
            <div className="flex items-center justify-between">
              <TrendingUp className="text-blue-600" size={24} />
              <span className="text-2xl font-bold text-blue-700">{stats.average}</span>
            </div>
            <p className="text-sm text-blue-600 mt-1">Moyenne Classe</p>
          </div>

          <div className="bg-green-50 rounded-xl p-4 border border-green-200">
            <div className="flex items-center justify-between">
              <Award className="text-green-600" size={24} />
              <span className="text-2xl font-bold text-green-700">{stats.highest}</span>
            </div>
            <p className="text-sm text-green-600 mt-1">Note Max</p>
          </div>

          <div className="bg-red-50 rounded-xl p-4 border border-red-200">
            <div className="flex items-center justify-between">
              <AlertCircle className="text-red-600" size={24} />
              <span className="text-2xl font-bold text-red-700">{stats.lowest}</span>
            </div>
            <p className="text-sm text-red-600 mt-1">Note Min</p>
          </div>

          <div className="bg-purple-50 rounded-xl p-4 border border-purple-200">
            <div className="flex items-center justify-between">
              <BarChart3 className="text-purple-600" size={24} />
              <span className="text-2xl font-bold text-purple-700">{stats.passRate}%</span>
            </div>
            <p className="text-sm text-purple-600 mt-1">Taux de Réussite</p>
          </div>
        </div>
      )}

      {/* Grades Table */}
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
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">#</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Étudiant</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Numéro</th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase">Note / {selectedExam ? exams.find(e => e.id === selectedExam)?.max_score : 20}</th>
                  <th className="px-6 py-4 text-center text-xs font-semibold text-gray-600 uppercase">Moyenne</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {students.map((student, index) => {
                  const currentGrade = grades[student.student_id]?.[0]?.score || '';
                  const average = calculateAverage(student.student_id);
                  const avgNum = parseFloat(average);
                  
                  return (
                    <tr key={student.student_id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 text-sm text-gray-600">{index + 1}</td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">
                          {student.first_name} {student.last_name}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-600">{student.student_number}</td>
                      <td className="px-6 py-4">
                        <input
                          type="number"
                          value={currentGrade}
                          onChange={(e) => handleGradeChange(student.student_id, e.target.value)}
                          className="w-24 px-3 py-2 text-center border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                          min="0"
                          max={selectedExam ? exams.find(e => e.id === selectedExam)?.max_score : 20}
                          step="0.25"
                          placeholder="--"
                        />
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                          avgNum >= 10 ? 'bg-green-100 text-green-700' : 
                          avgNum >= 8 ? 'bg-yellow-100 text-yellow-700' : 
                          avgNum > 0 ? 'bg-red-100 text-red-700' : 
                          'bg-gray-100 text-gray-700'
                        }`}>
                          {average}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Save Button */}
          <div className="bg-gray-50 px-6 py-4 flex justify-end gap-3 border-t border-gray-200">
            <button
              onClick={() => fetchCourseGrades()}
              className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <RefreshCw className="inline w-4 h-4 mr-2" />
              Annuler
            </button>
            <button
              onClick={handleSaveGrades}
              disabled={saving}
              className="px-6 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:bg-gray-300"
            >
              {saving ? (
                <>
                  <RefreshCw className="inline w-4 h-4 mr-2 animate-spin" />
                  Enregistrement...
                </>
              ) : (
                <>
                  <Save className="inline w-4 h-4 mr-2" />
                  Enregistrer les notes
                </>
              )}
            </button>
          </div>
        </div>
      ) : selectedCourse ? (
        <div className="text-center py-12 bg-white rounded-xl shadow-md">
          <Users size={64} className="mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg">Aucun étudiant inscrit</p>
        </div>
      ) : (
        <div className="text-center py-12 bg-white rounded-xl shadow-md">
          <Award size={64} className="mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg mb-2">Sélectionnez un cours pour commencer</p>
        </div>
      )}
    </div>
  );
};

export default TeacherGrades;
