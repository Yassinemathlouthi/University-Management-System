import React, { useState, useEffect } from 'react';
import { Users, UserPlus, X, Check, Loader, Search, CheckCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const StudentAssignment = ({ groupId, groupName, specialtyId, levelId, departmentId, programCode, onClose }) => {
  const [availableStudents, setAvailableStudents] = useState([]);
  const [assignedStudents, setAssignedStudents] = useState([]);
  const [selectedStudents, setSelectedStudents] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  
  // Check if this is a Tronc Commun group
  const isTroncCommun = programCode && programCode.startsWith('TC-');

  useEffect(() => {
    fetchData();
  }, [groupId]);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // Fetch available students with filters
      const params = {};
      
      // For Tronc Commun groups, filter by department instead of program
      if (isTroncCommun && departmentId) {
        params.departmentId = departmentId;
      } else if (specialtyId) {
        // For regular groups, filter by specialty/program
        params.specialtyId = specialtyId;
      }
      
      // Always filter by group's level (year)
      if (levelId) {
        params.levelId = levelId;
      }

      const availableRes = await api.get(`/api/groupes/students/available`, { params });
      setAvailableStudents(availableRes.data || []);

      // Fetch already assigned students
      const assignedRes = await api.get(`/api/groupes/${groupId}/students`);
      setAssignedStudents(assignedRes.data || []);
    } catch (error) {
      console.error('Error fetching students:', error);
      toast.error('Erreur lors du chargement des étudiants');
    } finally {
      setIsLoading(false);
    }
  };

  const handleToggleStudent = (studentId) => {
    setSelectedStudents(prev =>
      prev.includes(studentId)
        ? prev.filter(id => id !== studentId)
        : [...prev, studentId]
    );
  };

  const handleAssignStudents = async () => {
    if (selectedStudents.length === 0) {
      toast.error('Veuillez sélectionner au moins un étudiant');
      return;
    }

    setIsSaving(true);
    try {
      const response = await api.post(`/api/groupes/${groupId}/students`, {
        studentIds: selectedStudents
      });

      toast.success(`${selectedStudents.length} étudiant(s) assigné(s) avec succès`);
      
      // Clear selections and refresh data
      setSelectedStudents([]);
      
      // Force reload both lists
      setIsLoading(true);
      await fetchData();
      setIsLoading(false);
    } catch (error) {
      console.error('Error assigning students:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Erreur lors de l\'assignation';
      toast.error(errorMessage);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRemoveStudent = async (studentId, studentName) => {
    if (!window.confirm(`Retirer ${studentName} du groupe ?`)) {
      return;
    }

    try {
      await api.delete(`/api/groupes/${groupId}/students/${studentId}`);
      toast.success('Étudiant retiré du groupe');
      await fetchData(); // Refresh the lists
    } catch (error) {
      console.error('Error removing student:', error);
      const errorMessage = error.response?.data?.message || error.message || 'Erreur lors de la suppression';
      toast.error(errorMessage);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader className="w-8 h-8 animate-spin text-[#005B9A]" />
      </div>
    );
  }

  // Filter students based on search term
  const filterStudents = (students) => {
    if (!searchTerm.trim()) return students;
    const term = searchTerm.toLowerCase();
    return students.filter(student => 
      `${student.firstName} ${student.lastName}`.toLowerCase().includes(term) ||
      student.email.toLowerCase().includes(term)
    );
  };

  const filteredAvailable = filterStudents(availableStudents);
  const filteredAssigned = filterStudents(assignedStudents);

  return (
    <div className="space-y-4">
      {/* Header with Stats */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Users className="w-6 h-6 text-[#005B9A]" />
            Gestion des Étudiants
          </h3>
          <p className="text-sm text-gray-600 mt-1">Groupe: <span className="font-semibold text-[#005B9A]">{groupName}</span></p>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 border border-blue-200 rounded-xl p-3">
          <div className="flex items-center gap-3">
            <div className="bg-white p-2 rounded-lg shadow-sm">
              <UserPlus className="w-5 h-5 text-blue-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-blue-600 uppercase tracking-wide">Disponibles</p>
              <p className="text-2xl font-bold text-blue-900">{availableStudents.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-green-50 to-green-100 border border-green-200 rounded-xl p-3">
          <div className="flex items-center gap-3">
            <div className="bg-white p-2 rounded-lg shadow-sm">
              <CheckCircle className="w-5 h-5 text-green-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-green-600 uppercase tracking-wide">Assignés</p>
              <p className="text-2xl font-bold text-green-900">{assignedStudents.length}</p>
            </div>
          </div>
        </div>

        <div className="bg-gradient-to-br from-purple-50 to-purple-100 border border-purple-200 rounded-xl p-3">
          <div className="flex items-center gap-3">
            <div className="bg-white p-2 rounded-lg shadow-sm">
              <Users className="w-5 h-5 text-purple-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-purple-600 uppercase tracking-wide">Sélectionnés</p>
              <p className="text-2xl font-bold text-purple-900">{selectedStudents.length}</p>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar and Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            placeholder="Rechercher un étudiant par nom ou email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all"
          />
        </div>


      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Available Students */}
        <div className="bg-white border-2 border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] px-4 py-3 flex items-center justify-between">
            <div className="flex items-center gap-2 text-white">
              <UserPlus className="w-5 h-5" />
              <h4 className="font-semibold">Étudiants Disponibles</h4>
              <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs font-bold">
                {filteredAvailable.length}
              </span>
            </div>
            {selectedStudents.length > 0 && (
              <button
                onClick={handleAssignStudents}
                disabled={isSaving}
                className="px-3 py-1.5 bg-white text-[#005B9A] rounded-lg hover:bg-gray-100 transition-colors text-sm font-semibold flex items-center gap-2 disabled:opacity-50 shadow-md"
              >
                {isSaving ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    Assignation...
                  </>
                ) : (
                  <>
                    <Check className="w-4 h-4" />
                    Assigner ({selectedStudents.length})
                  </>
                )}
              </button>
            )}
          </div>

          <div className="space-y-1 h-[450px] overflow-y-auto p-2">
            {filteredAvailable.length === 0 ? (
              <div className="text-center py-12">
                <UserPlus className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500 font-medium">
                  {searchTerm ? 'Aucun résultat trouvé' : 'Aucun étudiant disponible'}
                </p>
                <p className="text-sm text-gray-400 mt-1">
                  {searchTerm ? 'Essayez un autre terme de recherche' : 'Tous les étudiants sont assignés'}
                </p>
              </div>
            ) : (
              filteredAvailable.map((student) => (
                <label
                  key={student.id}
                  className={`flex items-center gap-3 p-2.5 rounded-lg cursor-pointer transition-all ${
                    selectedStudents.includes(student.id)
                      ? 'bg-blue-50 border-2 border-[#005B9A] shadow-sm'
                      : 'border-2 border-transparent hover:bg-gray-50 hover:border-gray-200'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={selectedStudents.includes(student.id)}
                    onChange={() => handleToggleStudent(student.id)}
                    className="w-5 h-5 text-[#005B9A] rounded focus:ring-[#005B9A]"
                  />
                  <div className="flex-1 min-w-0">
                    <p className="font-semibold text-gray-900 truncate">
                      {student.firstName} {student.lastName}
                    </p>
                    <p className="text-sm text-gray-500 truncate">{student.email}</p>
                  </div>
                  {selectedStudents.includes(student.id) && (
                    <CheckCircle className="w-5 h-5 text-[#005B9A] flex-shrink-0" />
                  )}
                </label>
              ))
            )}
          </div>
        </div>

        {/* Assigned Students */}
        <div className="bg-white border-2 border-gray-200 rounded-xl shadow-sm overflow-hidden">
          <div className="bg-gradient-to-r from-green-500 to-green-600 px-4 py-3 flex items-center gap-2 text-white">
            <CheckCircle className="w-5 h-5" />
            <h4 className="font-semibold">Étudiants Assignés</h4>
            <span className="bg-white/20 px-2 py-0.5 rounded-full text-xs font-bold">
              {filteredAssigned.length}
            </span>
          </div>

          <div className="space-y-1 h-[450px] overflow-y-auto p-2">
            {filteredAssigned.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-12 h-12 mx-auto text-gray-300 mb-3" />
                <p className="text-gray-500 font-medium">
                  {searchTerm ? 'Aucun résultat trouvé' : 'Aucun étudiant assigné'}
                </p>
                <p className="text-sm text-gray-400 mt-1">
                  {searchTerm ? 'Essayez un autre terme de recherche' : 'Sélectionnez des étudiants à gauche'}
                </p>
              </div>
            ) : (
              filteredAssigned.map((student) => (
                <div
                  key={student.id}
                  className="flex items-center justify-between p-2.5 rounded-lg border-2 border-green-200 bg-green-50 hover:bg-green-100 transition-colors group"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div className="bg-green-500 p-1.5 rounded-full">
                      <CheckCircle className="w-4 h-4 text-white" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-gray-900 truncate">
                        {student.firstName} {student.lastName}
                      </p>
                      <p className="text-sm text-gray-600 truncate">{student.email}</p>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Assigné le {new Date(student.assignedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={() => handleRemoveStudent(student.id, `${student.firstName} ${student.lastName}`)}
                    className="opacity-0 group-hover:opacity-100 p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all"
                    title="Retirer du groupe"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="flex items-center justify-between pt-3 border-t">
        <div className="text-sm text-gray-600">
          {selectedStudents.length > 0 ? (
            <span className="font-semibold text-[#005B9A]">
              ✓ {selectedStudents.length} étudiant(s) sélectionné(s)
            </span>
          ) : (
            <span>Cochez des étudiants pour les assigner au groupe</span>
          )}
        </div>
        <button
          onClick={onClose}
          className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors font-medium"
        >
          Fermer
        </button>
      </div>
    </div>
  );
};

export default StudentAssignment;
