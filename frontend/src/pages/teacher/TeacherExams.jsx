import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useLocation, useNavigate } from 'react-router-dom';
import { 
  FileText, Calendar, Clock, Users, MapPin, Plus, Edit, Trash2,
  AlertCircle, CheckCircle, X, Save, RefreshCw, Eye
} from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherExams = () => {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [courses, setCourses] = useState([]);
  const [exams, setExams] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editingExam, setEditingExam] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [activeTab, setActiveTab] = useState('upcoming');
  
  const [formData, setFormData] = useState({
    course_id: location.state?.courseId || '',
    group_id: '',
    exam_type: 'Exam',
    exam_date: '',
    exam_time: '08:00',
    duration_minutes: 120,
    room_id: '',
    max_score: 20,
    weight: 1,
    instructions: ''
  });
  
  const [selectedCourseGroups, setSelectedCourseGroups] = useState([]);

  useEffect(() => {
    if (user?.id) {
      fetchTeacherCourses();
      fetchRooms();
    }
  }, [user]);

  useEffect(() => {
    if (user?.teacher_id || user?.id) {
      fetchTeacherExams();
    }
  }, [user, activeTab]);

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

  const fetchRooms = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/salles`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setRooms(response.data || []);
    } catch (err) {
      console.error('Error fetching rooms:', err);
    }
  };

  const fetchTeacherExams = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const teacherId = teacherRes.data.id;
      const response = await axios.get(`${API_URL}/api/exams/teacher/${teacherId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      setExams(response.data || []);
    } catch (err) {
      console.error('Error fetching exams:', err);
      setError('Erreur lors du chargement des examens');
    } finally {
      setLoading(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    
    if (name === 'course_id') {
      // Load groups for selected course (course IDs are UUIDs, not integers)
      const selectedCourse = courses.find(c => c.id === value);
      setSelectedCourseGroups(selectedCourse?.groups || []);
      setFormData(prev => ({ ...prev, [name]: value, group_id: '' }));
    } else {
      setFormData(prev => ({ ...prev, [name]: value }));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    try {
      setSaving(true);
      setError(null);
      const token = localStorage.getItem('accessToken');

      if (editingExam) {
        await axios.put(`${API_URL}/api/exams/${editingExam.id}`, formData, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        setSuccess('Examen mis à jour avec succès');
      } else {
        await axios.post(`${API_URL}/api/exams`, formData, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        setSuccess('Examen créé et étudiants notifiés');
      }

      setShowModal(false);
      resetForm();
      fetchTeacherExams();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error saving exam:', err);
      setError(err.response?.data?.error || 'Erreur lors de l\'enregistrement de l\'examen');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (examId) => {
    if (!window.confirm('Êtes-vous sûr de vouloir supprimer cet examen ?')) return;

    try {
      const token = localStorage.getItem('accessToken');
      await axios.delete(`${API_URL}/api/exams/${examId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      setSuccess('Examen supprimé');
      fetchTeacherExams();
      setTimeout(() => setSuccess(null), 3000);
    } catch (err) {
      console.error('Error deleting exam:', err);
      setError('Erreur lors de la suppression');
    }
  };

  const handleEdit = (exam) => {
    setEditingExam(exam);
    setFormData({
      course_id: exam.course_id,
      exam_type: exam.exam_type,
      exam_date: exam.exam_date.split('T')[0],
      exam_time: exam.exam_time,
      duration_minutes: exam.duration_minutes,
      room_id: exam.room_id || '',
      max_score: exam.max_score,
      weight: exam.weight || 1,
      instructions: exam.instructions || ''
    });
    setShowModal(true);
  };

  const resetForm = () => {
    setFormData({
      course_id: location.state?.courseId || '',
      group_id: '',
      exam_type: 'Exam',
      exam_date: '',
      exam_time: '08:00',
      duration_minutes: 120,
      room_id: '',
      max_score: 20,
      weight: 1,
      instructions: ''
    });
    setSelectedCourseGroups([]);
    setEditingExam(null);
  };

  const filterExams = () => {
    const now = new Date();
    return exams.filter(exam => {
      const examDate = new Date(exam.exam_date);
      if (activeTab === 'upcoming') {
        return examDate >= now;
      } else {
        return examDate < now;
      }
    }).sort((a, b) => {
      const dateA = new Date(a.exam_date);
      const dateB = new Date(b.exam_date);
      return activeTab === 'upcoming' ? dateA - dateB : dateB - dateA;
    });
  };

  const filteredExams = filterExams();

  const formatDate = (dateStr) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString('fr-FR', { 
      weekday: 'long', 
      year: 'numeric', 
      month: 'long', 
      day: 'numeric' 
    });
  };

  const getExamTypeColor = (type) => {
    switch (type) {
      case 'Midterm': return 'bg-blue-100 text-blue-700';
      case 'Final': return 'bg-red-100 text-red-700';
      case 'Quiz': return 'bg-yellow-100 text-yellow-700';
      case 'Practical': return 'bg-green-100 text-green-700';
      default: return 'bg-purple-100 text-purple-700';
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex justify-between items-center mb-8">
        <div>
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Gestion des Examens</h1>
          <p className="text-gray-600">Créez et gérez vos examens</p>
        </div>
        <button
          onClick={() => {
            resetForm();
            setShowModal(true);
          }}
          className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors flex items-center gap-2"
        >
          <Plus size={20} />
          Nouvel Examen
        </button>
      </div>

      {/* Messages */}
      {error && (
        <div className="mb-4 bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
            <p className="text-red-800">{error}</p>
            <button onClick={() => setError(null)} className="ml-auto">
              <X size={20} className="text-red-600" />
            </button>
          </div>
        </div>
      )}

      {success && (
        <div className="mb-4 bg-green-50 border-l-4 border-green-400 p-4 rounded-lg">
          <div className="flex items-center">
            <CheckCircle className="w-5 h-5 text-green-600 mr-2" />
            <p className="text-green-800">{success}</p>
            <button onClick={() => setSuccess(null)} className="ml-auto">
              <X size={20} className="text-green-600" />
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="bg-white rounded-xl shadow-md mb-6">
        <div className="flex border-b border-gray-200">
          <button
            onClick={() => setActiveTab('upcoming')}
            className={`flex-1 px-6 py-4 text-sm font-medium transition-colors ${
              activeTab === 'upcoming'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <Calendar className="inline w-4 h-4 mr-2" />
            À venir ({exams.filter(e => new Date(e.exam_date) >= new Date()).length})
          </button>
          <button
            onClick={() => setActiveTab('past')}
            className={`flex-1 px-6 py-4 text-sm font-medium transition-colors ${
              activeTab === 'past'
                ? 'text-blue-600 border-b-2 border-blue-600'
                : 'text-gray-600 hover:text-gray-900'
            }`}
          >
            <FileText className="inline w-4 h-4 mr-2" />
            Passés ({exams.filter(e => new Date(e.exam_date) < new Date()).length})
          </button>
        </div>
      </div>

      {/* Exams List */}
      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      ) : filteredExams.length > 0 ? (
        <div className="grid grid-cols-1 gap-4">
          {filteredExams.map(exam => (
            <div key={exam.id} className="bg-white rounded-xl shadow-md hover:shadow-lg transition-shadow p-6">
              <div className="flex justify-between items-start mb-4">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-2">
                    <h3 className="text-xl font-bold text-gray-900">{exam.code} - {exam.subject_name}</h3>
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${getExamTypeColor(exam.exam_type)}`}>
                      {exam.exam_type}
                    </span>
                  </div>
                  <p className="text-gray-600 mb-1">{exam.group_name || 'Tous les groupes'}</p>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => handleEdit(exam)}
                    className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                    title="Modifier"
                  >
                    <Edit size={18} />
                  </button>
                  <button
                    onClick={() => handleDelete(exam.id)}
                    className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                    title="Supprimer"
                  >
                    <Trash2 size={18} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div className="flex items-center gap-2 text-gray-700">
                  <Calendar size={18} className="text-gray-400" />
                  <span className="text-sm">{formatDate(exam.exam_date)}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <Clock size={18} className="text-gray-400" />
                  <span className="text-sm">{exam.exam_time} ({exam.duration_minutes} min)</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <MapPin size={18} className="text-gray-400" />
                  <span className="text-sm">{exam.room_name || 'Salle non définie'}</span>
                </div>
                <div className="flex items-center gap-2 text-gray-700">
                  <Users size={18} className="text-gray-400" />
                  <span className="text-sm">{exam.student_count || 0} étudiants</span>
                </div>
              </div>

              {exam.instructions && (
                <div className="mt-4 p-3 bg-gray-50 rounded-lg">
                  <p className="text-sm text-gray-700">{exam.instructions}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-12 bg-white rounded-xl shadow-md">
          <FileText size={64} className="mx-auto mb-4 text-gray-400" />
          <p className="text-gray-600 text-lg">
            {activeTab === 'upcoming' ? 'Aucun examen à venir' : 'Aucun examen passé'}
          </p>
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900">
                {editingExam ? 'Modifier l\'examen' : 'Nouvel Examen'}
              </h2>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Cours *</label>
                  <select
                    name="course_id"
                    value={formData.course_id}
                    onChange={handleInputChange}
                    required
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
                  <label className="block text-sm font-medium text-gray-700 mb-2">Groupe *</label>
                  <select
                    name="group_id"
                    value={formData.group_id}
                    onChange={handleInputChange}
                    required
                    disabled={!formData.course_id}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100"
                  >
                    <option value="">Sélectionner un groupe</option>
                    {selectedCourseGroups.map(group => (
                      <option key={group.id} value={group.id}>
                        {group.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Type *</label>
                  <select
                    name="exam_type"
                    value={formData.exam_type}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="Exam">Examen</option>
                    <option value="Midterm">Partiel</option>
                    <option value="Final">Final</option>
                    <option value="Quiz">Quiz</option>
                    <option value="Practical">TP</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Salle</label>
                  <select
                    name="room_id"
                    value={formData.room_id}
                    onChange={handleInputChange}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  >
                    <option value="">Aucune salle</option>
                    {rooms.map(room => (
                      <option key={room.id} value={room.id}>
                        {room.name} (Capacité: {room.capacity})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Date *</label>
                  <input
                    type="date"
                    name="exam_date"
                    value={formData.exam_date}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Heure *</label>
                  <input
                    type="time"
                    name="exam_time"
                    value={formData.exam_time}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Durée (minutes) *</label>
                  <input
                    type="number"
                    name="duration_minutes"
                    value={formData.duration_minutes}
                    onChange={handleInputChange}
                    required
                    min="15"
                    max="300"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">Note max *</label>
                  <input
                    type="number"
                    name="max_score"
                    value={formData.max_score}
                    onChange={handleInputChange}
                    required
                    min="1"
                    max="100"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">Instructions</label>
                  <textarea
                    name="instructions"
                    value={formData.instructions}
                    onChange={handleInputChange}
                    rows="3"
                    placeholder="Instructions supplémentaires pour les étudiants..."
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-4 border-t border-gray-200">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    resetForm();
                  }}
                  className="px-6 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-100 transition-colors"
                >
                  Annuler
                </button>
                <button
                  type="submit"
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
                      {editingExam ? 'Mettre à jour' : 'Créer l\'examen'}
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherExams;
