import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Award, TrendingUp, TrendingDown, BarChart3, Filter, AlertCircle, RefreshCw } from 'lucide-react';
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import api from '../services/api';
import toast from 'react-hot-toast';

const StudentGrades = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [grades, setGrades] = useState([]);
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState('all');
  const [selectedType, setSelectedType] = useState('all');
  const [statistics, setStatistics] = useState({});

  useEffect(() => {
    if (user?.id) {
      fetchData();
    }
  }, [user]);

  const fetchData = async () => {
    if (!user?.id) return;
    
    setLoading(true);
    setError(null);
    
    try {
      // Use Promise.allSettled to handle errors gracefully
      const results = await Promise.allSettled([
        api.get(`/api/grades/student/${user.id}`),
        api.get(`/api/courses/student/${user.id}`)
      ]);

      // Process grades result
      if (results[0].status === 'fulfilled') {
        const response = results[0].value;
        if (response.data) {
          const gradesData = Array.isArray(response.data) ? response.data : (response.data.grades || []);
          setGrades(gradesData);
          calculateStatistics(gradesData);
        }
      } else {
        console.error('Error fetching grades:', results[0].reason);
        // Keep existing grades if available
      }

      // Process courses result
      if (results[1].status === 'fulfilled') {
        const response = results[1].value;
        if (response.data) {
          setCourses(response.data || []);
        }
      } else {
        console.error('Error fetching courses:', results[1].reason);
        // Keep existing courses if available
      }

      // Check if all requests failed
      const failedCount = results.filter(r => r.status === 'rejected').length;
      if (failedCount > 0) {
        if (failedCount === results.length) {
          setError('Erreur lors du chargement des données. Vérifiez votre connexion.');
        } else {
          setError(`Certaines données n'ont pas pu être chargées (${failedCount}/${results.length}).`);
        }
      } else {
        setError(null);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      setError('Erreur lors du chargement des données. Réessayez.');
    } finally {
      setLoading(false);
    }
  };

  const calculateStatistics = (gradesData) => {
    if (gradesData.length === 0) {
      setStatistics({ gpa: 0, total: 0, average: 0, highest: 0, lowest: 0 });
      return;
    }

    const scores = gradesData.map(g => (g.score / g.max_score) * 20);
    const sum = scores.reduce((a, b) => a + b, 0);
    const average = sum / scores.length;

    setStatistics({
      gpa: average.toFixed(2),
      total: gradesData.length,
      average: average.toFixed(2),
      highest: Math.max(...scores).toFixed(2),
      lowest: Math.min(...scores).toFixed(2)
    });
  };

  const filteredGrades = grades.filter(grade => {
    const courseMatch = selectedCourse === 'all' || grade.course_id === selectedCourse;
    const typeMatch = selectedType === 'all' || grade.assessment_type === selectedType;
    return courseMatch && typeMatch;
  });

  // Prepare chart data
  const progressionData = filteredGrades
    .sort((a, b) => new Date(a.graded_at) - new Date(b.graded_at))
    .map(grade => ({
      date: new Date(grade.graded_at).toLocaleDateString('fr-FR', { month: 'short', day: 'numeric' }),
      note: ((grade.score / grade.max_score) * 20).toFixed(2),
      course: grade.course_name
    }));

  const courseGradesData = courses
    .map(course => {
      const courseGrades = filteredGrades.filter(g => g.course_id === course.id);
      if (courseGrades.length === 0) return null;
      
      const avg = courseGrades.reduce((sum, g) => sum + (g.score / g.max_score) * 20, 0) / courseGrades.length;
      
      return {
        name: course.code || course.name.substring(0, 15),
        moyenne: avg.toFixed(2)
      };
    })
    .filter(Boolean);

  const assessmentTypes = [...new Set(grades.map(g => g.assessment_type))];

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Mes Notes</h1>
        <p className="text-gray-600">Consultez vos résultats et votre progression</p>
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
              onClick={fetchData}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
        <div className="bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-xl p-6 shadow-lg text-white">
          <div className="flex items-center justify-between mb-2">
            <Award size={32} />
          </div>
          <h3 className="text-4xl font-bold">{statistics.gpa}</h3>
          <p className="text-white/80">Moyenne générale</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <BarChart3 className="text-blue-500" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{statistics.total}</h3>
          <p className="text-gray-600">Évaluations</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingUp className="text-green-500" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{statistics.highest}</h3>
          <p className="text-gray-600">Meilleure note</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <TrendingDown className="text-red-500" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{statistics.lowest}</h3>
          <p className="text-gray-600">Note la plus basse</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-3xl">
              {parseFloat(statistics.gpa) >= 16 ? '🌟' : parseFloat(statistics.gpa) >= 12 ? '✅' : parseFloat(statistics.gpa) >= 10 ? '📊' : '⚠️'}
            </span>
          </div>
          <h3 className="text-2xl font-bold text-gray-800">
            {parseFloat(statistics.gpa) >= 16 ? 'Excellent' : parseFloat(statistics.gpa) >= 12 ? 'Bien' : parseFloat(statistics.gpa) >= 10 ? 'Passable' : 'À améliorer'}
          </h3>
          <p className="text-gray-600">Appréciation</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl p-6 shadow-lg mb-8 border border-gray-200">
        <div className="flex items-center gap-2 mb-4">
          <Filter size={20} className="text-gray-600" />
          <h3 className="text-lg font-bold text-gray-800">Filtres</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Cours</label>
            <select
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
            >
              <option value="all">Tous les cours</option>
              {courses.map(course => (
                <option key={course.id} value={course.id}>
                  {course.name} ({course.code})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">Type d'évaluation</label>
            <select
              value={selectedType}
              onChange={(e) => setSelectedType(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
            >
              <option value="all">Tous les types</option>
              {assessmentTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* Charts */}
      {progressionData.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 mb-8">
          {/* Progression Chart */}
          <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Progression des notes</h3>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={progressionData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="date" style={{ fontSize: '12px' }} />
                <YAxis domain={[0, 20]} />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="note" stroke="#005B9A" strokeWidth={3} name="Note (/20)" />
              </LineChart>
            </ResponsiveContainer>
          </div>

          {/* Course Averages Chart */}
          <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
            <h3 className="text-lg font-bold text-gray-800 mb-4">Moyennes par cours</h3>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={courseGradesData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" style={{ fontSize: '12px' }} angle={-45} textAnchor="end" height={80} />
                <YAxis domain={[0, 20]} />
                <Tooltip />
                <Legend />
                <Bar dataKey="moyenne" fill="#00B8D4" name="Moyenne (/20)" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Grades Table */}
      <div className="bg-white rounded-xl shadow-lg overflow-hidden border border-gray-200">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-800">Toutes les notes</h2>
        </div>

        {filteredGrades.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <Award size={64} className="mx-auto mb-4 opacity-50" />
            <p>Aucune note disponible</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Cours</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Type</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Score</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Note /20</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Appréciation</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {filteredGrades.map((grade) => {
                  const score20 = (grade.score / grade.max_score) * 20;
                  const appreciation = score20 >= 16 ? { text: 'Excellent', color: 'text-green-600 bg-green-100' } :
                                      score20 >= 14 ? { text: 'Très bien', color: 'text-blue-600 bg-blue-100' } :
                                      score20 >= 12 ? { text: 'Bien', color: 'text-cyan-600 bg-cyan-100' } :
                                      score20 >= 10 ? { text: 'Passable', color: 'text-yellow-600 bg-yellow-100' } :
                                      { text: 'Insuffisant', color: 'text-red-600 bg-red-100' };

                  return (
                    <tr key={grade.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 text-sm">
                        <div className="font-semibold text-gray-900">{grade.course_name}</div>
                        <div className="text-gray-500">{grade.course_code}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="px-3 py-1 inline-flex text-xs font-semibold rounded-full bg-gray-100 text-gray-700">
                          {grade.assessment_type}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {new Date(grade.graded_at).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 font-semibold">
                        {grade.score} / {grade.max_score}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-2xl font-bold text-[#005B9A]">
                          {score20.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`px-3 py-1 inline-flex text-sm font-semibold rounded-full ${appreciation.color}`}>
                          {appreciation.text}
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
    </div>
  );
};

export default StudentGrades;

