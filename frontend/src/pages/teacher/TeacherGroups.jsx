import React, { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthProvider';
import { useNavigate } from 'react-router-dom';
import {
  Users,
  BookOpen,
  Calendar,
  ChevronRight,
  RefreshCw,
  AlertCircle,
  UserCheck
} from 'lucide-react';
import axios from 'axios';
import toast from 'react-hot-toast';
import Breadcrumb from '../../components/Breadcrumb';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const TeacherGroups = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  const [groups, setGroups] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (user?.id) {
      loadTeacherGroups();
    }
  }, [user]);

  const loadTeacherGroups = async () => {
    try {
      setLoading(true);
      setError(null);
      const token = localStorage.getItem('accessToken');
      
      // Get all sessions for this teacher
      const response = await axios.get(
        `${API_URL}/api/schedules/admin/sessions?teacher=${user.id}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      const sessions = response.data || [];
      
      // Extract unique groups from sessions
      const groupsMap = new Map();
      
      sessions.forEach(session => {
        if (session.group_id && session.group_name) {
          if (!groupsMap.has(session.group_id)) {
            groupsMap.set(session.group_id, {
              id: session.group_id,
              name: session.group_name,
              code: session.group_code || '',
              subjects: new Set(),
              sessionCount: 0
            });
          }
          
          const group = groupsMap.get(session.group_id);
          if (session.subject_name) {
            group.subjects.add(session.subject_name);
          }
          group.sessionCount++;
        }
      });
      
      // Convert Map to array and format subjects
      const groupsArray = Array.from(groupsMap.values()).map(group => ({
        ...group,
        subjects: Array.from(group.subjects),
        subjectCount: group.subjects.length
      }));
      
      // Get student counts for each group
      const groupsWithStudents = await Promise.all(
        groupsArray.map(async (group) => {
          try {
            const studentsRes = await axios.get(
              `${API_URL}/api/groupes/${group.id}/students`,
              {
                headers: { 'Authorization': `Bearer ${token}` }
              }
            );
            
            return {
              ...group,
              studentCount: studentsRes.data?.length || 0
            };
          } catch (err) {
            console.warn(`Could not load students for group ${group.id}:`, err.message);
            return {
              ...group,
              studentCount: 0
            };
          }
        })
      );
      
      setGroups(groupsWithStudents);
    } catch (err) {
      console.error('Error loading teacher groups:', err);
      setError('Erreur lors du chargement des groupes');
      toast.error('Impossible de charger les groupes');
    } finally {
      setLoading(false);
    }
  };

  const handleViewGroup = (group) => {
    navigate(`/teacher/groups/${group.id}`, {
      state: { groupData: group }
    });
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">Chargement des groupes...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <Breadcrumb />
      
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Mes Groupes</h1>
        <p className="text-gray-600">Consultez et gérez vos groupes d'étudiants</p>
      </div>

      {/* Controls */}
      <div className="flex justify-between items-center mb-6">
        <div className="text-sm text-gray-600">
          {groups.length} groupe{groups.length !== 1 ? 's' : ''} trouvé{groups.length !== 1 ? 's' : ''}
        </div>
        
        <button
          onClick={loadTeacherGroups}
          className="flex items-center gap-2 px-4 py-2 bg-white border border-gray-300 rounded-lg hover:bg-gray-50 transition"
        >
          <RefreshCw className="w-4 h-4" />
          Actualiser
        </button>
      </div>

      {/* Error Message */}
      {error && (
        <div className="mb-6 bg-red-50 border-l-4 border-red-400 p-4 rounded-lg">
          <div className="flex items-center">
            <AlertCircle className="w-5 h-5 text-red-400 mr-2" />
            <p className="text-red-700">{error}</p>
          </div>
        </div>
      )}

      {/* Groups Grid */}
      {groups.length === 0 ? (
        <div className="bg-white rounded-lg shadow p-12 text-center">
          <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-gray-900 mb-2">
            Aucun groupe trouvé
          </h3>
          <p className="text-gray-600">
            Vous n'avez pas encore de groupes assignés
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {groups.map((group) => (
            <div
              key={group.id}
              className="bg-white rounded-lg shadow hover:shadow-lg transition-shadow cursor-pointer border border-gray-200"
              onClick={() => handleViewGroup(group)}
            >
              <div className="p-6">
                {/* Group Header */}
                <div className="flex items-start justify-between mb-4">
                  <div className="flex-1">
                    <h3 className="text-lg font-semibold text-gray-900 mb-1">
                      {group.name}
                    </h3>
                    {group.code && (
                      <p className="text-sm text-gray-500">{group.code}</p>
                    )}
                  </div>
                  <ChevronRight className="w-5 h-5 text-gray-400" />
                </div>

                {/* Stats */}
                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="bg-blue-50 rounded-lg p-3 text-center">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <UserCheck className="w-4 h-4 text-blue-600" />
                      <span className="text-2xl font-bold text-blue-900">
                        {group.studentCount}
                      </span>
                    </div>
                    <div className="text-xs text-blue-600">Étudiants</div>
                  </div>
                  
                  <div className="bg-purple-50 rounded-lg p-3 text-center">
                    <div className="flex items-center justify-center gap-2 mb-1">
                      <Calendar className="w-4 h-4 text-purple-600" />
                      <span className="text-2xl font-bold text-purple-900">
                        {group.sessionCount}
                      </span>
                    </div>
                    <div className="text-xs text-purple-600">Séances</div>
                  </div>
                </div>

                {/* Subjects */}
                {group.subjects.length > 0 && (
                  <div className="border-t border-gray-200 pt-4">
                    <div className="flex items-center gap-2 mb-2">
                      <BookOpen className="w-4 h-4 text-gray-500" />
                      <span className="text-sm font-medium text-gray-700">
                        Matières enseignées
                      </span>
                    </div>
                    <div className="space-y-1">
                      {group.subjects.slice(0, 2).map((subject, index) => (
                        <div
                          key={index}
                          className="text-sm text-gray-600 pl-6"
                        >
                          • {subject}
                        </div>
                      ))}
                      {group.subjects.length > 2 && (
                        <div className="text-sm text-blue-600 pl-6">
                          + {group.subjects.length - 2} autre{group.subjects.length - 2 !== 1 ? 's' : ''}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="bg-gray-50 px-6 py-3 rounded-b-lg">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">Voir les détails</span>
                  <ChevronRight className="w-4 h-4 text-gray-400" />
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Summary */}
      {groups.length > 0 && (
        <div className="mt-8 bg-white rounded-lg shadow p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Résumé</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="text-center p-4 bg-blue-50 rounded-lg">
              <div className="text-3xl font-bold text-blue-600">
                {groups.length}
              </div>
              <div className="text-sm text-gray-600">
                Groupe{groups.length !== 1 ? 's' : ''} total{groups.length !== 1 ? 'aux' : ''}
              </div>
            </div>
            <div className="text-center p-4 bg-green-50 rounded-lg">
              <div className="text-3xl font-bold text-green-600">
                {groups.reduce((sum, g) => sum + g.studentCount, 0)}
              </div>
              <div className="text-sm text-gray-600">
                Étudiants total{groups.reduce((sum, g) => sum + g.studentCount, 0) !== 1 ? 'aux' : ''}
              </div>
            </div>
            <div className="text-center p-4 bg-purple-50 rounded-lg">
              <div className="text-3xl font-bold text-purple-600">
                {groups.reduce((sum, g) => sum + g.sessionCount, 0)}
              </div>
              <div className="text-sm text-gray-600">
                Séances total{groups.reduce((sum, g) => sum + g.sessionCount, 0) !== 1 ? 'es' : 'e'}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeacherGroups;
