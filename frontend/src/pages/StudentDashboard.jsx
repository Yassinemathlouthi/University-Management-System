import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Link } from 'react-router-dom';
import { BookOpen, Calendar, Award, Clock, TrendingUp, Users, AlertTriangle, AlertCircle, RefreshCw } from 'lucide-react';
import dashboardService from '../services/dashboardService';
import { attendanceService } from '../services/attendanceService';

const StudentDashboard = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sectionErrors, setSectionErrors] = useState({});
  const [courses, setCourses] = useState([]);
  const [todaySchedule, setTodaySchedule] = useState([]);
  const [weeklySchedule, setWeeklySchedule] = useState([]);
  const [recentGrades, setRecentGrades] = useState([]);
  const [exams, setExams] = useState([]);
  const [averageGrade, setAverageGrade] = useState(0);
  const [totalHours, setTotalHours] = useState(0);
  const [eliminationRules, setEliminationRules] = useState(null);

  useEffect(() => {
    if (user?.id) {
      fetchStudentData();
      fetchEliminationRules();
    }
  }, [user]);

  const fetchEliminationRules = async () => {
    try {
      const { data, error: err } = await attendanceService.getEliminationRules(user.id);
      if (data) {
        setEliminationRules(data);
      } else if (err) {
        console.warn('Error fetching elimination rules:', err);
      }
    } catch (err) {
      console.warn('Error fetching elimination rules:', err);
    }
  };

  const fetchStudentData = async () => {
    if (!user?.id) return;

    setLoading(true);
    setError(null);
    setSectionErrors({});

    try {
      const { data, failures, failedCount, totalRequests } = await dashboardService.fetchStudentOverview(user.id);

      if (data.courses) {
        setCourses(data.courses);
      }

      if (data.schedule) {
        setTodaySchedule(data.schedule);
      }

      if (data.weeklySchedule) {
        setWeeklySchedule(data.weeklySchedule);
      }

      if (data.exams) {
        setExams(data.exams);
      }

      if (data.grades) {
        const grades = data.grades || [];
        setRecentGrades(grades.slice(0, 3));
        if (grades.length > 0) {
          const avg = grades.reduce((sum, g) => sum + (g.score / g.max_score * 20), 0) / grades.length;
          setAverageGrade(avg.toFixed(2));
        } else {
          setAverageGrade(0);
        }
      }

      setSectionErrors(failures);

      if (failedCount === totalRequests) {
        setError('Impossible de charger vos données. Vérifiez que les services sont démarrés puis réessayez.');
      } else if (failedCount > 0) {
        const sections = Object.keys(failures).join(', ');
        setError(`Certaines données sont indisponibles (${failedCount}/${totalRequests}) : ${sections}.`);
      } else {
        setError(null);
      }
    } catch (err) {
      console.error('Error fetching student data:', err);
      setError('Erreur lors du chargement des données. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Calculate total hours from all weekly sessions
    const calculateHours = () => {
      if (weeklySchedule.length > 0) {
        // Calculate based on actual session durations
        const totalMinutes = weeklySchedule.reduce((sum, session) => {
          if (session.start_time && session.end_time) {
            const [startHour, startMin] = session.start_time.split(':').map(Number);
            const [endHour, endMin] = session.end_time.split(':').map(Number);
            const duration = (endHour * 60 + endMin) - (startHour * 60 + startMin);
            return sum + duration;
          }
          return sum;
        }, 0);
        return Math.round(totalMinutes / 60 * 10) / 10; // Round to 1 decimal
      }
      return 0;
    };
    
    setTotalHours(calculateHours());
  }, [weeklySchedule]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  const stats = [
    { icon: BookOpen, label: 'Cours Inscrits', value: courses.length.toString(), color: 'from-[#005B9A] to-[#0077B6]', key: 'courses' },
    { icon: Calendar, label: 'Examens à Venir', value: exams.length.toString(), color: 'from-[#00B8D4] to-[#00ACC1]', key: 'exams' },
    { icon: Award, label: 'Moyenne Générale', value: averageGrade || '0', color: 'from-green-500 to-green-600', key: 'grades' },
    { icon: Clock, label: 'Heures de Cours', value: `${totalHours}h`, color: 'from-purple-500 to-purple-600', key: 'courses' }
  ];

  return (
    <div>
      {/* Welcome Banner */}
      <div className="bg-gradient-to-r from-[#005B9A] to-[#00B8D4] rounded-2xl p-8 mb-8 text-white shadow-2xl">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-4xl font-bold mb-2">Bienvenue, {user?.firstName}! 🎓</h1>
            <p className="text-blue-100 text-lg">Institut Supérieur des Études Technologiques de Tozeur</p>
            <div className="flex items-center gap-4 mt-4">
              <span className="px-4 py-2 bg-white/20 rounded-full text-sm backdrop-blur-sm">
                👨‍🎓 Étudiant
              </span>
              <span className="px-4 py-2 bg-white/20 rounded-full text-sm backdrop-blur-sm">
                📅 {new Date().toLocaleDateString('fr-FR', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
              </span>
            </div>
          </div>
          <div className="w-32 h-32 bg-white/20 rounded-full flex items-center justify-center backdrop-blur-sm">
            <Users size={64} className="text-white" />
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchStudentData}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Statistics */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-8">
        {stats.map((stat, index) => (
          <div key={index} className="bg-white rounded-2xl p-6 shadow-lg hover:shadow-2xl transition-all duration-300 border border-gray-100">
            <div className="flex items-center justify-between mb-4">
              <div className={`w-14 h-14 bg-gradient-to-br ${stat.color} rounded-xl flex items-center justify-center shadow-lg`}>
                <stat.icon size={28} className="text-white" />
              </div>
            </div>
            <h3 className="text-3xl font-bold text-gray-800 mb-1">{stat.value}</h3>
            <p className="text-gray-600">{stat.label}</p>
            {sectionErrors[stat.key] && (
              <p className="mt-3 text-xs text-yellow-700 bg-yellow-50 border-l-4 border-yellow-400 px-2 py-1 rounded">
                {sectionErrors[stat.key]}
              </p>
            )}
          </div>
        ))}
      </div>

      {/* My Class Quick Link */}
      <Link to="/my-class" className="block mb-8">
        <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] rounded-2xl p-6 shadow-xl hover:shadow-2xl transition-all duration-300 group">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="bg-white/20 backdrop-blur-sm p-4 rounded-xl group-hover:bg-white/30 transition-all">
                <Users size={32} className="text-white" />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-white mb-1">Ma Classe</h3>
                <p className="text-blue-100">Découvrez votre groupe, département, et camarades de classe</p>
              </div>
            </div>
            <div className="text-white opacity-70 group-hover:opacity-100 group-hover:translate-x-2 transition-all">
              <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
              </svg>
            </div>
          </div>
        </div>
      </Link>

      {/* Elimination Risk Warning */}
      {eliminationRules && (eliminationRules.summary?.eliminated > 0 || eliminationRules.summary?.atRisk > 0) && (
        <div className="bg-red-50 border-l-4 border-red-500 rounded-xl p-6 mb-8 shadow-lg">
          <div className="flex items-start gap-4">
            <AlertTriangle className="text-red-600 flex-shrink-0" size={32} />
            <div className="flex-1">
              <h3 className="text-xl font-bold text-red-800 mb-2">
                ⚠️ {eliminationRules.summary.eliminated > 0 ? 'Avertissement d\'Élimination' : 'Attention: Risque d\'Élimination'}
              </h3>
              <p className="text-red-700 mb-4">
                {eliminationRules.summary.eliminated > 0
                  ? `Vous êtes éliminé dans ${eliminationRules.summary.eliminated} cours à cause d'absences excessives.`
                  : `Vous êtes à risque d'élimination dans ${eliminationRules.summary.atRisk} cours.`}
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
                {eliminationRules.courses
                  ?.filter(c => c.status !== 'OK')
                  .slice(0, 2)
                  .map((course) => (
                    <div key={course.course_id} className="bg-white rounded-lg p-3 border border-red-200">
                      <div className="flex items-center justify-between mb-1">
                        <h4 className="font-semibold text-gray-800 text-sm">{course.course_name}</h4>
                        <span className={`px-2 py-0.5 rounded-full text-xs font-bold ${
                          course.status === 'ELIMINATED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                        }`}>
                          {course.status === 'ELIMINATED' ? '🚫' : '⚠️'} {course.absenceRate}%
                        </span>
                      </div>
                      <p className="text-xs text-gray-600">{course.message}</p>
                    </div>
                  ))}
              </div>
              <Link
                to="/absences"
                className="inline-flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-colors font-semibold text-sm"
              >
                Voir mes absences →
              </Link>
            </div>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Upcoming Classes */}
        <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
            <Calendar className="text-[#005B9A]" />
            Emploi du Temps Aujourd'hui
          </h2>
          {sectionErrors.schedule && (
            <div className="mb-4 text-sm text-yellow-700 bg-yellow-50 border-l-4 border-yellow-400 px-3 py-2 rounded">
              {sectionErrors.schedule}
            </div>
          )}
          <div className="space-y-4">
            {todaySchedule.length > 0 ? (
              todaySchedule.map((classItem, index) => (
                <div key={index} className="p-4 bg-gradient-to-r from-blue-50 to-cyan-50 rounded-xl border border-blue-100 hover:shadow-md transition-all">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-bold text-gray-800 mb-1">{classItem.course_name}</h3>
                      <p className="text-sm text-gray-600 mb-1">👨‍🏫 {classItem.teacher_name}</p>
                      <div className="flex items-center gap-4 text-sm text-gray-500">
                        <span className="flex items-center gap-1">
                          <Clock size={14} />
                          {classItem.start_time} - {classItem.end_time}
                        </span>
                        <span>📍 {classItem.room_name || 'Salle TBA'}</span>
                      </div>
                    </div>
                    <span className="px-3 py-1 bg-[#005B9A] text-white rounded-full text-xs font-semibold">
                      Aujourd'hui
                    </span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Calendar size={48} className="mx-auto mb-2 opacity-50" />
                <p>Aucun cours aujourd'hui</p>
              </div>
            )}
          </div>
        </div>

        {/* Recent Grades */}
        <div className="bg-white rounded-2xl p-6 shadow-lg border border-gray-100">
          <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
            <Award className="text-[#00B8D4]" />
            Notes Récentes
          </h2>
          {sectionErrors.grades && (
            <div className="mb-4 text-sm text-yellow-700 bg-yellow-50 border-l-4 border-yellow-400 px-3 py-2 rounded">
              {sectionErrors.grades}
            </div>
          )}
          <div className="space-y-4">
            {recentGrades.length > 0 ? (
              recentGrades.map((grade, index) => {
                const gradeValue = (grade.score / grade.max_score * 20).toFixed(2);
                const status = gradeValue >= 16 ? 'Excellent' : gradeValue >= 14 ? 'Bien' : gradeValue >= 12 ? 'Assez Bien' : 'Passable';
                return (
                  <div key={index} className="p-4 bg-gradient-to-r from-green-50 to-emerald-50 rounded-xl border border-green-100 hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <h3 className="font-bold text-gray-800">{grade.course_name}</h3>
                      <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        gradeValue >= 16 ? 'bg-green-100 text-green-700' :
                        gradeValue >= 14 ? 'bg-blue-100 text-blue-700' :
                        'bg-yellow-100 text-yellow-700'
                      }`}>
                        {status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-gray-600">📅 {new Date(grade.graded_at).toLocaleDateString('fr-FR')}</span>
                      <span className="text-2xl font-bold text-gray-800">{gradeValue}/20</span>
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="text-center py-8 text-gray-500">
                <Award size={48} className="mx-auto mb-2 opacity-50" />
                <p>Aucune note disponible</p>
              </div>
            )}
          </div>
          <div className="mt-6 p-4 bg-gradient-to-r from-[#FFD100] to-[#FFC107] rounded-xl">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-gray-800">Moyenne Générale</span>
              <div className="flex items-center gap-2">
                <TrendingUp className="text-green-600" size={20} />
                <span className="text-2xl font-bold text-gray-800">{averageGrade}/20</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default StudentDashboard;

