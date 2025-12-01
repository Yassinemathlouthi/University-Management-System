import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Link } from 'react-router-dom';
import { 
  Users, BookOpen, Calendar, Award, ClipboardCheck, TrendingUp, 
  AlertCircle, RefreshCw, AlertTriangle, Clock, MapPin, 
  FileText, BarChart3, Target, UserCheck
} from 'lucide-react';
import axios from 'axios';
import Breadcrumb from '../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [courses, setCourses] = useState([]);
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [upcomingExams, setUpcomingExams] = useState([]);
  const [totalStudents, setTotalStudents] = useState(0);
  const [totalGroups, setTotalGroups] = useState(0);
  const [weeklyHours, setWeeklyHours] = useState(0);
  const [pendingSessions, setPendingSessions] = useState([]);
  const [nextSession, setNextSession] = useState(null);

  useEffect(() => {
    if (user?.id) {
      fetchTeacherData();
      fetchPendingSessions();
    }
  }, [user]);

  const fetchPendingSessions = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      const teacherId = teacherRes.data.id;
      const today = new Date();
      const startDate = new Date(today);
      startDate.setDate(today.getDate() - 7); // Last 7 days
      
      const response = await axios.get(
        `${API_URL}/api/attendance/teacher/${teacherId}/sessions?startDate=${startDate.toISOString().split('T')[0]}&endDate=${today.toISOString().split('T')[0]}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      // Filter sessions that are past but don't have attendance marked
      const sessions = response.data?.sessions || [];
      const pending = sessions.filter(session => {
        const sessionDate = new Date(session.sessionDate);
        return sessionDate < today && !session.attendanceMarked;
      });
      
      setPendingSessions(pending);
    } catch (err) {
      console.error('Error fetching pending sessions:', err);
      setPendingSessions([]);
    }
  };

  const fetchTeacherData = async () => {
    if (!user?.id) return;

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('accessToken');
      
      // Get teacher ID from user ID
      const teacherRes = await axios.get(`${API_URL}/api/teachers/user/${user.id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      // Use user.id (not teacher_id) because schedule_sessions.teacher_id references users.id
      const teacherUserId = user.id;
      
      // Get teacher's sessions
      const sessionsResponse = await axios.get(
        `${API_URL}/api/schedules/admin/sessions?teacher=${teacherUserId}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      const sessions = sessionsResponse.data || [];
      
      // Calculate weekly hours
      const totalMinutes = sessions.reduce((sum, session) => {
        const start = new Date(`2000-01-01 ${session.start_time}`);
        const end = new Date(`2000-01-01 ${session.end_time}`);
        return sum + (end - start) / (1000 * 60);
      }, 0);
      setWeeklyHours(Math.round(totalMinutes / 60));
      
      // Get unique courses and groups from sessions
      const uniqueCourses = [];
      const courseMap = new Map();
      const uniqueGroupIds = new Set();
      
      sessions.forEach(session => {
        if (session.group_id) {
          uniqueGroupIds.add(session.group_id);
        }
        
        if (!courseMap.has(session.subject_id)) {
          courseMap.set(session.subject_id, {
            id: session.subject_id,
            name: session.subject_name,
            code: session.subject_code,
            groups: new Set([session.group_id]),
            student_count: 0,
            sessions: 1
          });
        } else {
          const course = courseMap.get(session.subject_id);
          course.groups.add(session.group_id);
          course.sessions++;
        }
      });
      
      setTotalGroups(uniqueGroupIds.size);
      
      // Get student counts for each course
      let totalStudentsCount = 0;
      const studentIds = new Set();
      
      for (const [courseId, course] of courseMap) {
        let courseStudents = 0;
        for (const groupId of course.groups) {
          try {
            const studentsRes = await axios.get(
              `${API_URL}/api/groupes/${groupId}/students`,
              { headers: { 'Authorization': `Bearer ${token}` } }
            );
            const groupStudents = studentsRes.data || [];
            courseStudents += groupStudents.length;
            groupStudents.forEach(s => studentIds.add(s.student_id));
          } catch (err) {
            console.error(`Error fetching students for group ${groupId}:`, err);
          }
        }
        course.student_count = courseStudents;
        course.groups = Array.from(course.groups);
        uniqueCourses.push(course);
      }
      
      setTotalStudents(studentIds.size);
      setCourses(uniqueCourses);
      
      // Get today's sessions
      const today = new Date();
      const currentDay = today.getDay();
      const adjustedDay = currentDay === 0 ? 7 : currentDay;
      
      const todaySessions = sessions.filter(s => s.day_of_week === adjustedDay);
      setTodaySchedule(todaySessions);
      
      // Find next upcoming session
      const currentTime = today.toTimeString().substring(0, 5);
      const upcomingSessions = sessions.filter(session => {
        if (session.day_of_week > adjustedDay) return true;
        if (session.day_of_week === adjustedDay && session.start_time > currentTime) return true;
        return false;
      }).sort((a, b) => {
        if (a.day_of_week !== b.day_of_week) return a.day_of_week - b.day_of_week;
        return a.start_time.localeCompare(b.start_time);
      });
      
      if (upcomingSessions.length > 0) {
        setNextSession(upcomingSessions[0]);
      }
      
      // Get upcoming exams
      try {
        const examsRes = await axios.get(
          `${API_URL}/api/exams/teacher/${teacherUserId}`,
          { headers: { 'Authorization': `Bearer ${token}` } }
        );
        
        const allExams = examsRes.data || [];
        const upcoming = allExams.filter(exam => {
          const examDate = new Date(exam.exam_date);
          return examDate >= today;
        }).sort((a, b) => new Date(a.exam_date) - new Date(b.exam_date)).slice(0, 3);
        
        setUpcomingExams(upcoming);
      } catch (err) {
        console.error('Error fetching exams:', err);
        setUpcomingExams([]);
      }
      
      setError(null);
    } catch (err) {
      console.error('Error fetching teacher data:', err);
      setError('Erreur lors du chargement des données. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  const stats = [
    { 
      icon: BookOpen, 
      label: 'Matières Enseignées', 
      value: courses.length.toString(), 
      color: 'from-blue-500 to-blue-600',
      bgColor: 'bg-blue-50',
      iconColor: 'text-blue-600'
    },
    { 
      icon: Users, 
      label: 'Étudiants (Unique)', 
      value: totalStudents.toString(), 
      color: 'from-cyan-500 to-cyan-600',
      bgColor: 'bg-cyan-50',
      iconColor: 'text-cyan-600'
    },
    { 
      icon: UserCheck, 
      label: 'Groupes', 
      value: totalGroups.toString(), 
      color: 'from-green-500 to-green-600',
      bgColor: 'bg-green-50',
      iconColor: 'text-green-600'
    },
    { 
      icon: Clock, 
      label: 'Heures/Semaine', 
      value: weeklyHours.toString() + 'h', 
      color: 'from-purple-500 to-purple-600',
      bgColor: 'bg-purple-50',
      iconColor: 'text-purple-600'
    }
  ];

  const DAYS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-b-4 border-cyan-600 mx-auto mb-4"></div>
          <p className="text-gray-600 text-lg">Chargement de votre espace...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <Breadcrumb />
      
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-cyan-600 via-blue-600 to-purple-600 rounded-2xl p-8 mb-6 text-white shadow-xl relative overflow-hidden">
        <div className="absolute top-0 right-0 w-64 h-64 bg-white/10 rounded-full -mr-32 -mt-32"></div>
        <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/10 rounded-full -ml-24 -mb-24"></div>
        <div className="relative z-10">
          <h1 className="text-4xl font-bold mb-2">👨‍🏫 Bonjour, {user?.firstName || 'Enseignant'}!</h1>
          <p className="text-cyan-100 text-lg mb-4">Bienvenue sur votre tableau de bord - ISET Tozeur</p>
          <div className="flex items-center gap-4 flex-wrap">
            <span className="px-4 py-2 bg-white/20 rounded-full text-sm backdrop-blur-sm">
              📅 {new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
            </span>
            {todaySchedule.length > 0 && (
              <span className="px-4 py-2 bg-white/20 rounded-full text-sm backdrop-blur-sm">
                📚 {todaySchedule.length} cours aujourd'hui
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-red-50 border-l-4 border-red-400 p-4 rounded-lg mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-red-600 mr-2" />
              <p className="text-red-800">{error}</p>
            </div>
            <button
              onClick={fetchTeacherData}
              className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Pending Attendance Alert */}
      {pendingSessions.length > 0 && (
        <div className="bg-amber-50 border-l-4 border-amber-400 p-4 rounded-lg mb-6">
          <div className="flex items-start">
            <AlertTriangle className="w-5 h-5 text-amber-600 mr-3 flex-shrink-0 mt-0.5" />
            <div className="flex-1">
              <h3 className="font-semibold text-amber-800 mb-1">
                {pendingSessions.length} séance{pendingSessions.length > 1 ? 's' : ''} en attente de présence
              </h3>
              <p className="text-sm text-amber-700 mb-2">
                Vous avez des séances passées sans marquage de présence.
              </p>
              <Link 
                to="/teacher/attendance"
                className="inline-flex items-center gap-2 px-4 py-2 bg-amber-600 text-white rounded-lg hover:bg-amber-700 transition text-sm"
              >
                <ClipboardCheck className="w-4 h-4" />
                Marquer maintenant
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Statistics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-6">
        {stats.map((stat, index) => (
          <div key={index} className="bg-white rounded-xl p-6 shadow-lg hover:shadow-xl transition-all border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <div className={`w-14 h-14 ${stat.bgColor} rounded-xl flex items-center justify-center`}>
                <stat.icon size={28} className={stat.iconColor} />
              </div>
            </div>
            <h3 className="text-3xl font-bold text-gray-900 mb-1">{stat.value}</h3>
            <p className="text-gray-600 text-sm">{stat.label}</p>
          </div>
        ))}
      </div>

      {/* Next Session Highlight */}
      {nextSession && (
        <div className="bg-gradient-to-r from-green-50 to-emerald-50 border border-green-200 rounded-xl p-6 mb-6 shadow-md">
          <div className="flex items-start gap-4">
            <div className="w-12 h-12 bg-green-600 rounded-xl flex items-center justify-center flex-shrink-0">
              <Clock className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1">
              <h3 className="text-lg font-bold text-gray-900 mb-1">🕐 Prochain Cours</h3>
              <p className="text-2xl font-bold text-green-700 mb-2">{nextSession.subject_name}</p>
              <div className="flex items-center gap-4 text-sm text-gray-700 flex-wrap">
                <span className="flex items-center gap-1">
                  <Calendar size={16} />
                  {DAYS[nextSession.day_of_week]}
                </span>
                <span className="flex items-center gap-1">
                  <Clock size={16} />
                  {nextSession.start_time?.substring(0, 5)} - {nextSession.end_time?.substring(0, 5)}
                </span>
                <span className="flex items-center gap-1">
                  <MapPin size={16} />
                  {nextSession.room_name || 'Salle à confirmer'}
                </span>
                <span className="flex items-center gap-1">
                  <Users size={16} />
                  {nextSession.group_name}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Today's Schedule */}
        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <Calendar className="text-cyan-600" />
              Emploi du Temps Aujourd'hui
            </h2>
            <span className="px-3 py-1 bg-cyan-100 text-cyan-700 rounded-full text-sm font-semibold">
              {todaySchedule.length} cours
            </span>
          </div>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {todaySchedule.length > 0 ? (
              todaySchedule.sort((a, b) => a.start_time.localeCompare(b.start_time)).map((session, index) => (
                <div key={index} className="p-4 bg-gradient-to-r from-cyan-50 to-blue-50 rounded-lg border border-cyan-100 hover:shadow-md transition">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="font-bold text-gray-900">{session.subject_name}</h3>
                      <p className="text-sm text-gray-600">{session.group_name}</p>
                    </div>
                    <span className="px-2 py-1 bg-cyan-600 text-white rounded text-xs font-semibold">
                      {session.session_type}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-600">
                    <span className="flex items-center gap-1">
                      <Clock size={14} />
                      {session.start_time?.substring(0, 5)} - {session.end_time?.substring(0, 5)}
                    </span>
                    <span className="flex items-center gap-1">
                      <MapPin size={14} />
                      {session.room_name || 'Salle TBA'}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-gray-400">
                <Calendar size={48} className="mx-auto mb-3 opacity-50" />
                <p>Aucun cours aujourd'hui</p>
                <p className="text-sm mt-1">Profitez de votre journée! 🎉</p>
              </div>
            )}
          </div>
        </div>

        {/* Upcoming Exams */}
        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-100">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
              <FileText className="text-purple-600" />
              Examens à Venir
            </h2>
            <Link 
              to="/teacher/exams"
              className="text-sm text-purple-600 hover:text-purple-700 font-medium"
            >
              Voir tous →
            </Link>
          </div>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {upcomingExams.length > 0 ? (
              upcomingExams.map((exam, index) => (
                <div key={index} className="p-4 bg-gradient-to-r from-purple-50 to-pink-50 rounded-lg border border-purple-100 hover:shadow-md transition">
                  <div className="flex items-start justify-between mb-2">
                    <div>
                      <h3 className="font-bold text-gray-900">{exam.subject_name}</h3>
                      <p className="text-sm text-gray-600">{exam.group_name}</p>
                    </div>
                    <span className="px-2 py-1 bg-purple-600 text-white rounded text-xs font-semibold">
                      {exam.exam_type}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-sm text-gray-600">
                    <span className="flex items-center gap-1">
                      <Calendar size={14} />
                      {new Date(exam.exam_date).toLocaleDateString('fr-FR')}
                    </span>
                    <span className="flex items-center gap-1">
                      <Clock size={14} />
                      {exam.exam_time}
                    </span>
                    <span className="flex items-center gap-1">
                      <Award size={14} />
                      /{exam.max_score}
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-12 text-gray-400">
                <FileText size={48} className="mx-auto mb-3 opacity-50" />
                <p>Aucun examen programmé</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* My Courses Overview */}
      <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-100 mb-6">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="text-blue-600" />
            Mes Matières
          </h2>
          <Link 
            to="/teacher/courses"
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            Voir détails →
          </Link>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {courses.slice(0, 6).map((course, index) => (
            <div key={index} className="p-4 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-lg border border-blue-100 hover:shadow-md transition">
              <div className="flex items-start justify-between mb-3">
                <div>
                  <h3 className="font-bold text-gray-900 mb-1">{course.name}</h3>
                  <p className="text-sm text-gray-600">{course.code}</p>
                </div>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-1 text-gray-600">
                  <Users size={14} />
                  {course.student_count} étudiants
                </span>
                <span className="flex items-center gap-1 text-gray-600">
                  <BarChart3 size={14} />
                  {course.sessions} séances
                </span>
              </div>
            </div>
          ))}
          {courses.length === 0 && (
            <div className="col-span-3 text-center py-8 text-gray-400">
              <BookOpen size={48} className="mx-auto mb-3 opacity-50" />
              <p>Aucune matière assignée</p>
            </div>
          )}
        </div>
      </div>

      {/* Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/teacher/schedule"
          className="p-6 bg-gradient-to-br from-cyan-500 to-blue-600 text-white rounded-xl shadow-lg hover:shadow-xl transition hover:-translate-y-1"
        >
          <Calendar size={32} className="mb-3" />
          <h3 className="font-bold text-lg mb-1">Emploi du Temps</h3>
          <p className="text-sm text-cyan-100">Consulter mon planning</p>
        </Link>
        
        <Link
          to="/teacher/attendance"
          className="p-6 bg-gradient-to-br from-green-500 to-emerald-600 text-white rounded-xl shadow-lg hover:shadow-xl transition hover:-translate-y-1"
        >
          <ClipboardCheck size={32} className="mb-3" />
          <h3 className="font-bold text-lg mb-1">Présences</h3>
          <p className="text-sm text-green-100">Marquer les absences</p>
        </Link>
        
        <Link
          to="/teacher/grades"
          className="p-6 bg-gradient-to-br from-purple-500 to-pink-600 text-white rounded-xl shadow-lg hover:shadow-xl transition hover:-translate-y-1"
        >
          <Award size={32} className="mb-3" />
          <h3 className="font-bold text-lg mb-1">Notes</h3>
          <p className="text-sm text-purple-100">Saisir les notes</p>
        </Link>
        
        <Link
          to="/teacher/exams"
          className="p-6 bg-gradient-to-br from-orange-500 to-red-600 text-white rounded-xl shadow-lg hover:shadow-xl transition hover:-translate-y-1"
        >
          <FileText size={32} className="mb-3" />
          <h3 className="font-bold text-lg mb-1">Examens</h3>
          <p className="text-sm text-orange-100">Gérer les examens</p>
        </Link>
      </div>
    </div>
  );
};

export default TeacherDashboard;

