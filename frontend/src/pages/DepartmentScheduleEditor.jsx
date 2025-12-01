import { useState, useEffect } from 'react';
import { Calendar, Plus, AlertTriangle } from 'lucide-react';
import { toast } from 'react-hot-toast';
import schedulesService from '../services/schedulesService';
import directorsService from '../services/directorsService';
import api from '../services/api';

function DepartmentScheduleEditor() {
  const [myDepartments, setMyDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [schedules, setSchedules] = useState([]);
  const [conflicts, setConflicts] = useState([]);
  const [courses, setCourses] = useState([]);
  const [groups, setGroups] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const [formData, setFormData] = useState({
    courseId: '',
    groupId: '',
    roomId: '',
    date: '',
    startTime: '',
    endTime: '',
    dayOfWeek: 'Monday'
  });

  useEffect(() => {
    fetchMyDepartments();
    fetchResources();
  }, []);

  useEffect(() => {
    if (selectedDept) {
      fetchSchedules();
      fetchConflicts();
    }
  }, [selectedDept]);

  const fetchMyDepartments = async () => {
    const { data, error } = await directorsService.getMyDepartments();
    if (!error && data) {
      setMyDepartments(data || []);
      if (data.length > 0) {
        setSelectedDept(data[0].department_id);
      }
    }
    setLoading(false);
  };

  const fetchSchedules = async () => {
    if (!selectedDept) return;
    const { data } = await schedulesService.getSchedules({ departmentId: selectedDept });
    if (data) setSchedules(data);
  };

  const fetchConflicts = async () => {
    if (!selectedDept) return;
    const { data } = await schedulesService.getConflicts(selectedDept);
    if (data) setConflicts(data);
  };

  const fetchResources = async () => {
    try {
      const [coursesRes, groupsRes, roomsRes] = await Promise.all([
        api.get('/api/courses'),
        api.get('/api/groupes'),
        api.get('/api/salles')
      ]);
      setCourses(coursesRes.data || []);
      setGroups(groupsRes.data || []);
      setRooms(roomsRes.data || []);
    } catch (error) {
      console.error('Error fetching resources:', error);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    const { data, error } = await schedulesService.createSchedule(
      formData.courseId,
      formData.groupId,
      formData.roomId,
      formData.date,
      formData.startTime,
      formData.endTime,
      formData.dayOfWeek,
      selectedDept
    );

    if (error) {
      const errorMsg = error.response?.data?.message || 'Erreur lors de la création';
      toast.error(errorMsg);
    } else {
      toast.success('Séance créée avec succès');
      setShowForm(false);
      setFormData({
        courseId: '',
        groupId: '',
        roomId: '',
        date: '',
        startTime: '',
        endTime: '',
        dayOfWeek: 'Monday'
      });
      fetchSchedules();
      fetchConflicts();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <Calendar className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Gestion des Emplois du Temps</h1>
              <p className="text-sm text-gray-500">Créer et modifier les séances</p>
            </div>
          </div>
          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            <Plus className="h-5 w-5" />
            Nouvelle séance
          </button>
        </div>
      </div>

      {/* Conflicts Alert */}
      {conflicts.length > 0 && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 mb-6">
          <div className="flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-red-600 mt-0.5" />
            <div>
              <p className="font-medium text-red-900">{conflicts.length} conflit(s) détecté(s)</p>
              <ul className="mt-2 space-y-1 text-sm text-red-700">
                {conflicts.slice(0, 3).map((conflict, idx) => (
                  <li key={idx}>• {conflict.type}: {conflict.description}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Form */}
      {showForm && (
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <h2 className="text-lg font-semibold mb-4">Créer une séance</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Cours</label>
                <select
                  value={formData.courseId}
                  onChange={(e) => setFormData({ ...formData, courseId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="">Sélectionner</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>{c.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Groupe</label>
                <select
                  value={formData.groupId}
                  onChange={(e) => setFormData({ ...formData, groupId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="">Sélectionner</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>{g.nom}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Salle</label>
                <select
                  value={formData.roomId}
                  onChange={(e) => setFormData({ ...formData, roomId: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="">Sélectionner</option>
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>{r.nom}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Jour</label>
                <select
                  value={formData.dayOfWeek}
                  onChange={(e) => setFormData({ ...formData, dayOfWeek: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                >
                  <option value="Monday">Lundi</option>
                  <option value="Tuesday">Mardi</option>
                  <option value="Wednesday">Mercredi</option>
                  <option value="Thursday">Jeudi</option>
                  <option value="Friday">Vendredi</option>
                  <option value="Saturday">Samedi</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Date</label>
                <input
                  type="date"
                  value={formData.date}
                  onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Heure début</label>
                <input
                  type="time"
                  value={formData.startTime}
                  onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">Heure fin</label>
                <input
                  type="time"
                  value={formData.endTime}
                  onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg"
                  required
                />
              </div>
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Créer
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Schedules Table */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Séances planifiées</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-gray-200">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cours</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Groupe</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Salle</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Jour</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Horaire</th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {schedules.length === 0 ? (
                <tr>
                  <td colSpan="5" className="px-6 py-8 text-center text-gray-500">
                    Aucune séance planifiée
                  </td>
                </tr>
              ) : (
                schedules.map((schedule) => (
                  <tr key={schedule.id}>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">{schedule.course_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">{schedule.group_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">{schedule.room_name}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">{schedule.day_of_week}</td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm">
                      {schedule.start_time} - {schedule.end_time}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default DepartmentScheduleEditor;

