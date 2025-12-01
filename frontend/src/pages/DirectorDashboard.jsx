import { useState, useEffect } from 'react';
import { BarChart3, Users, Clock, AlertTriangle, TrendingUp, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import deptAnalyticsService from '../services/deptAnalyticsService';
import directorsService from '../services/directorsService';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6'];

function DirectorDashboard() {
  const [myDepartments, setMyDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [overview, setOverview] = useState(null);
  const [performance, setPerformance] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [absences, setAbsences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [analyticsError, setAnalyticsError] = useState(null);

  useEffect(() => {
    fetchMyDepartments();
  }, []);

  useEffect(() => {
    if (selectedDept) {
      fetchAnalytics();
    }
  }, [selectedDept]);

  const fetchMyDepartments = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await directorsService.getMyDepartments();
      if (err) {
        setError('Erreur lors du chargement des départements');
        toast.error('Erreur lors du chargement des départements');
      } else {
        setMyDepartments(data || []);
        if (data && data.length > 0) {
          setSelectedDept(data[0].department_id);
        }
      }
    } catch (err) {
      setError('Erreur lors du chargement des départements');
      console.error('Error fetching departments:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchAnalytics = async () => {
    if (!selectedDept) return;

    setAnalyticsError(null);
    
    try {
      // Use Promise.allSettled to handle errors gracefully
      const results = await Promise.allSettled([
        deptAnalyticsService.getDepartmentOverview(selectedDept),
        deptAnalyticsService.getStudentPerformance(selectedDept),
        deptAnalyticsService.getRoomOccupancy(selectedDept),
        deptAnalyticsService.getTeacherLoad(selectedDept),
        deptAnalyticsService.getAbsenceSummary(selectedDept)
      ]);

      // Process each result independently
      const [overviewRes, perfRes, roomsRes, teachersRes, absencesRes] = results;

      if (overviewRes.status === 'fulfilled' && overviewRes.value.data) {
        setOverview(overviewRes.value.data);
      } else {
        console.error('Error fetching overview:', overviewRes.status === 'rejected' ? overviewRes.reason : 'No data');
      }

      if (perfRes.status === 'fulfilled' && perfRes.value.data) {
        setPerformance(perfRes.value.data);
      } else {
        console.error('Error fetching performance:', perfRes.status === 'rejected' ? perfRes.reason : 'No data');
      }

      if (roomsRes.status === 'fulfilled' && roomsRes.value.data) {
        setRooms(roomsRes.value.data);
      } else {
        console.error('Error fetching rooms:', roomsRes.status === 'rejected' ? roomsRes.reason : 'No data');
      }

      if (teachersRes.status === 'fulfilled' && teachersRes.value.data) {
        setTeachers(teachersRes.value.data);
      } else {
        console.error('Error fetching teachers:', teachersRes.status === 'rejected' ? teachersRes.reason : 'No data');
      }

      if (absencesRes.status === 'fulfilled' && absencesRes.value.data) {
        setAbsences(absencesRes.value.data);
      } else {
        console.error('Error fetching absences:', absencesRes.status === 'rejected' ? absencesRes.reason : 'No data');
      }

      // Check if all requests failed
      const failedCount = results.filter(r => r.status === 'rejected' || (r.status === 'fulfilled' && !r.value.data)).length;
      if (failedCount > 0) {
        if (failedCount === results.length) {
          setAnalyticsError('Erreur lors du chargement des statistiques. Vérifiez votre connexion.');
        } else {
          setAnalyticsError(`Certaines statistiques n'ont pas pu être chargées (${failedCount}/${results.length}).`);
        }
      } else {
        setAnalyticsError(null);
      }
    } catch (err) {
      console.error('Error fetching analytics:', err);
      setAnalyticsError('Erreur lors du chargement des statistiques. Réessayez.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (myDepartments.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen text-gray-500">
        <AlertTriangle className="h-16 w-16 mb-4 text-gray-300" />
        <p className="text-lg">Vous n'êtes directeur d'aucun département</p>
      </div>
    );
  }

  const currentDept = myDepartments.find(d => d.department_id === selectedDept);

  return (
    <div className="p-6 max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <BarChart3 className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Tableau de Bord Directeur</h1>
              <p className="text-sm text-gray-500">Statistiques et analyses de votre département</p>
            </div>
          </div>

          {myDepartments.length > 1 && (
            <select
              value={selectedDept || ''}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            >
              {myDepartments.map((dept) => (
                <option key={dept.department_id} value={dept.department_id}>
                  {dept.department_code} - {dept.department_name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {/* KPIs */}
      {overview && (
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-6">
          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2 bg-blue-100 rounded-lg">
                <Users className="h-5 w-5 text-blue-600" />
              </div>
            </div>
            <p className="text-2xl font-bold text-gray-900">{overview.total_students || 0}</p>
            <p className="text-sm text-gray-500">Étudiants</p>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2 bg-green-100 rounded-lg">
                <TrendingUp className="h-5 w-5 text-green-600" />
              </div>
            </div>
            <p className="text-2xl font-bold text-gray-900">{overview.avg_gpa?.toFixed(2) || 'N/A'}</p>
            <p className="text-sm text-gray-500">Moyenne GPA</p>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2 bg-yellow-100 rounded-lg">
                <Clock className="h-5 w-5 text-yellow-600" />
              </div>
            </div>
            <p className="text-2xl font-bold text-gray-900">{overview.total_sessions || 0}</p>
            <p className="text-sm text-gray-500">Séances/semaine</p>
          </div>

          <div className="bg-white p-6 rounded-lg shadow">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2 bg-red-100 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-red-600" />
              </div>
            </div>
            <p className="text-2xl font-bold text-gray-900">{overview.at_risk_students || 0}</p>
            <p className="text-sm text-gray-500">Étudiants à risque</p>
          </div>
        </div>
      )}

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        {/* Student Performance */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold mb-4">Performance des Étudiants</h2>
          {performance.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={performance}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="range" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="count" fill="#3B82F6" name="Étudiants" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-gray-500 text-center py-12">Aucune donnée disponible</p>
          )}
        </div>

        {/* Room Occupancy */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold mb-4">Occupation des Salles</h2>
          {rooms.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={rooms}
                  dataKey="hours_used"
                  nameKey="room_name"
                  cx="50%"
                  cy="50%"
                  outerRadius={100}
                  label
                >
                  {rooms.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <p className="text-gray-500 text-center py-12">Aucune donnée disponible</p>
          )}
        </div>
      </div>

      {/* Tables Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Teacher Load */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold mb-4">Charge des Enseignants</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Enseignant</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Heures</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {teachers.length > 0 ? (
                  teachers.map((teacher, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2 text-sm text-gray-900">{teacher.teacher_name}</td>
                      <td className="px-4 py-2 text-sm text-gray-900 text-right">{teacher.total_hours}h</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="2" className="px-4 py-8 text-center text-gray-500">Aucune donnée</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Absence Summary */}
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold mb-4">Résumé des Absences</h2>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-gray-200">
              <thead>
                <tr>
                  <th className="px-4 py-2 text-left text-xs font-medium text-gray-500 uppercase">Cours</th>
                  <th className="px-4 py-2 text-right text-xs font-medium text-gray-500 uppercase">Absences</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {absences.length > 0 ? (
                  absences.map((abs, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-2 text-sm text-gray-900">{abs.course_name}</td>
                      <td className="px-4 py-2 text-sm text-gray-900 text-right">
                        <span className={`px-2 py-1 rounded text-xs font-medium ${
                          abs.absence_count > 10 ? 'bg-red-100 text-red-800' : 'bg-yellow-100 text-yellow-800'
                        }`}>
                          {abs.absence_count}
                        </span>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan="2" className="px-4 py-8 text-center text-gray-500">Aucune donnée</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}

export default DirectorDashboard;

