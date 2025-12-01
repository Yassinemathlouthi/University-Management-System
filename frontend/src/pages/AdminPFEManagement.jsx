import React, { useState, useEffect } from 'react';
import {
  FileText,
  Users,
  Calendar,
  MapPin,
  CheckCircle,
  XCircle,
  Clock,
  AlertCircle,
  Loader,
  Filter,
  Search,
  Eye,
  Edit,
  UserPlus,
  CalendarPlus,
  Award,
  Building2,
  Mail,
  Phone
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const AdminPFEManagement = () => {
  const [projects, setProjects] = useState([]);
  const [supervisors, setSupervisors] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedProject, setSelectedProject] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState(''); // 'view', 'approve', 'schedule', 'jury', 'grade'
  
  // Filters
  const [statusFilter, setStatusFilter] = useState('all');
  const [specialtyFilter, setSpecialtyFilter] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

  // Form states
  const [defenseForm, setDefenseForm] = useState({
    defenseDate: '',
    defenseRoom: ''
  });

  const [juryForm, setJuryForm] = useState({
    teacherId: '',
    role: 'examiner'
  });

  const [gradeForm, setGradeForm] = useState({
    juryId: '',
    grade: '',
    comments: ''
  });

  const [approvalForm, setApprovalForm] = useState({
    status: 'approved',
    comments: ''
  });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const [projectsRes, supervisorsRes] = await Promise.all([
        api.get('/api/pfe/projects'),
        api.get('/api/pfe/supervisors')
      ]);

      setProjects(projectsRes.data.projects || []);
      setSupervisors(supervisorsRes.data.supervisors || []);
    } catch (err) {
      console.error('Error fetching data:', err);
      toast.error('Impossible de charger les données');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchProjectDetails = async (projectId) => {
    try {
      const response = await api.get(`/api/pfe/projects/${projectId}`);
      setSelectedProject(response.data);
    } catch (err) {
      console.error('Error fetching project details:', err);
      toast.error('Impossible de charger les détails du projet');
    }
  };

  const handleApproveReject = async (projectId, status) => {
    try {
      await api.put(`/api/pfe/projects/${projectId}`, {
        status,
        approval_date: status === 'approved' ? new Date().toISOString().split('T')[0] : null
      });

      toast.success(status === 'approved' ? 'Projet approuvé!' : 'Projet rejeté');
      setShowModal(false);
      fetchData();
    } catch (err) {
      console.error('Error updating project:', err);
      toast.error('Erreur lors de la mise à jour');
    }
  };

  const handleScheduleDefense = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/api/pfe/projects/${selectedProject.project.id}/defense`, defenseForm);
      
      toast.success('Soutenance programmée avec succès!');
      setShowModal(false);
      setDefenseForm({ defenseDate: '', defenseRoom: '' });
      fetchData();
    } catch (err) {
      console.error('Error scheduling defense:', err);
      toast.error('Erreur lors de la programmation');
    }
  };

  const handleAssignJury = async (e) => {
    e.preventDefault();
    try {
      await api.post(`/api/pfe/projects/${selectedProject.project.id}/jury`, juryForm);
      
      toast.success('Membre du jury assigné!');
      setJuryForm({ teacherId: '', role: 'examiner' });
      fetchProjectDetails(selectedProject.project.id);
    } catch (err) {
      console.error('Error assigning jury:', err);
      toast.error(err.response?.data?.error || 'Erreur lors de l\'assignation');
    }
  };

  const handleRemoveJuryMember = async (juryId) => {
    if (!window.confirm('Êtes-vous sûr de vouloir retirer ce membre du jury?')) return;

    try {
      await api.delete(`/api/pfe/projects/${selectedProject.project.id}/jury/${juryId}`);
      
      toast.success('Membre du jury retiré');
      fetchProjectDetails(selectedProject.project.id);
    } catch (err) {
      console.error('Error removing jury member:', err);
      toast.error('Erreur lors du retrait');
    }
  };

  const handleSubmitGrade = async (e) => {
    e.preventDefault();
    try {
      await api.put(
        `/api/pfe/projects/${selectedProject.project.id}/jury/${gradeForm.juryId}/grade`,
        {
          grade: parseFloat(gradeForm.grade),
          comments: gradeForm.comments
        }
      );

      toast.success('Note soumise avec succès!');
      setGradeForm({ juryId: '', grade: '', comments: '' });
      fetchProjectDetails(selectedProject.project.id);
    } catch (err) {
      console.error('Error submitting grade:', err);
      toast.error('Erreur lors de la soumission');
    }
  };

  const openModal = async (mode, project) => {
    setModalMode(mode);
    if (mode !== 'view') {
      await fetchProjectDetails(project.id);
    } else {
      setSelectedProject({ project });
    }
    setShowModal(true);
  };

  const getStatusBadge = (status) => {
    const badges = {
      proposed: { color: 'yellow', label: 'Proposition', icon: Clock },
      approved: { color: 'green', label: 'Approuvé', icon: CheckCircle },
      rejected: { color: 'red', label: 'Rejeté', icon: XCircle },
      in_progress: { color: 'blue', label: 'En cours', icon: FileText },
      defense_scheduled: { color: 'purple', label: 'Soutenance programmée', icon: Calendar },
      completed: { color: 'green', label: 'Terminé', icon: Award }
    };

    const badge = badges[status] || badges.proposed;
    const Icon = badge.icon;

    return (
      <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-${badge.color}-100 text-${badge.color}-700`}>
        <Icon className="w-3 h-3" />
        {badge.label}
      </span>
    );
  };

  const filteredProjects = projects.filter(project => {
    const matchesStatus = statusFilter === 'all' || project.status === statusFilter;
    const matchesSpecialty = specialtyFilter === 'all' || project.specialty_code === specialtyFilter;
    const matchesSearch = searchTerm === '' || 
      project.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      project.student_name.toLowerCase().includes(searchTerm.toLowerCase());
    
    return matchesStatus && matchesSpecialty && matchesSearch;
  });

  const uniqueSpecialties = [...new Set(projects.map(p => p.specialty_code))];

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-[#005B9A] mx-auto mb-4" />
          <p className="text-gray-600">Chargement des projets PFE...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Gestion des PFE</h1>
              <p className="text-blue-100">Administration des projets de fin d'études</p>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-6 py-4">
              <p className="text-xs text-blue-100 mb-1">Total Projets</p>
              <p className="text-4xl font-bold">{projects.length}</p>
            </div>
          </div>
        </div>

        {/* Statistics Cards */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[
            { label: 'Propositions', status: 'proposed', color: 'yellow' },
            { label: 'Approuvés', status: 'approved', color: 'green' },
            { label: 'Soutenances', status: 'defense_scheduled', color: 'purple' },
            { label: 'Terminés', status: 'completed', color: 'green' }
          ].map(stat => {
            const count = projects.filter(p => p.status === stat.status).length;
            return (
              <div key={stat.status} className={`bg-white rounded-lg shadow-md p-4 border-l-4 border-${stat.color}-500`}>
                <p className="text-sm text-gray-600">{stat.label}</p>
                <p className="text-3xl font-bold text-gray-900 mt-1">{count}</p>
              </div>
            );
          })}
        </div>

        {/* Filters */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher par titre ou étudiant..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                />
              </div>
            </div>
            
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
            >
              <option value="all">Tous les statuts</option>
              <option value="proposed">Propositions</option>
              <option value="approved">Approuvés</option>
              <option value="in_progress">En cours</option>
              <option value="defense_scheduled">Soutenance programmée</option>
              <option value="completed">Terminés</option>
              <option value="rejected">Rejetés</option>
            </select>

            <select
              value={specialtyFilter}
              onChange={(e) => setSpecialtyFilter(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
            >
              <option value="all">Toutes les spécialités</option>
              {uniqueSpecialties.map(spec => (
                <option key={spec} value={spec}>{spec}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Projects List */}
        <div className="bg-white rounded-xl shadow-md overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b">
                <tr>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Étudiant</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Titre</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Spécialité</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Statut</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Soutenance</th>
                  <th className="px-6 py-4 text-left text-xs font-semibold text-gray-600 uppercase">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {filteredProjects.length === 0 ? (
                  <tr>
                    <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                      <AlertCircle className="w-12 h-12 mx-auto mb-2 text-gray-300" />
                      Aucun projet trouvé
                    </td>
                  </tr>
                ) : (
                  filteredProjects.map((project) => (
                    <tr key={project.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div>
                          <p className="font-semibold text-gray-900">{project.student_name}</p>
                          <p className="text-sm text-gray-600">{project.student_email}</p>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="font-medium text-gray-900">{project.title}</p>
                        {project.company_name && (
                          <p className="text-sm text-gray-600">🏢 {project.company_name}</p>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded text-xs font-medium">
                          {project.specialty_code}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(project.status)}
                      </td>
                      <td className="px-6 py-4">
                        {project.defense_date ? (
                          <div className="text-sm">
                            <p className="text-gray-900">{new Date(project.defense_date).toLocaleDateString('fr-FR')}</p>
                            {project.defense_room && (
                              <p className="text-gray-600">{project.defense_room}</p>
                            )}
                          </div>
                        ) : (
                          <span className="text-gray-400 text-sm">Non programmée</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => openModal('view', project)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Voir détails"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          
                          {project.status === 'proposed' && (
                            <>
                              <button
                                onClick={() => handleApproveReject(project.id, 'approved')}
                                className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                                title="Approuver"
                              >
                                <CheckCircle className="w-4 h-4" />
                              </button>
                              <button
                                onClick={() => handleApproveReject(project.id, 'rejected')}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                title="Rejeter"
                              >
                                <XCircle className="w-4 h-4" />
                              </button>
                            </>
                          )}

                          {(project.status === 'approved' || project.status === 'in_progress') && !project.defense_date && (
                            <button
                              onClick={() => openModal('schedule', project)}
                              className="p-2 text-purple-600 hover:bg-purple-50 rounded-lg transition-colors"
                              title="Programmer soutenance"
                            >
                              <CalendarPlus className="w-4 h-4" />
                            </button>
                          )}

                          {project.defense_date && (
                            <button
                              onClick={() => openModal('jury', project)}
                              className="p-2 text-orange-600 hover:bg-orange-50 rounded-lg transition-colors"
                              title="Gérer jury"
                            >
                              <UserPlus className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Modal */}
      {showModal && selectedProject && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-xl shadow-xl max-w-4xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b px-6 py-4 flex items-center justify-between">
              <h2 className="text-2xl font-bold text-gray-900">
                {modalMode === 'view' && 'Détails du Projet'}
                {modalMode === 'schedule' && 'Programmer la Soutenance'}
                {modalMode === 'jury' && 'Gestion du Jury'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="text-gray-400 hover:text-gray-600"
              >
                <XCircle className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Project Details - Always show */}
              <div className="space-y-4">
                <div>
                  <h3 className="font-semibold text-gray-700 mb-2">Titre</h3>
                  <p className="text-gray-900">{selectedProject.project.title}</p>
                </div>

                <div>
                  <h3 className="font-semibold text-gray-700 mb-2">Description</h3>
                  <p className="text-gray-700 leading-relaxed">{selectedProject.project.description}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <h3 className="font-semibold text-gray-700 mb-2">Étudiant</h3>
                    <p className="text-gray-900">{selectedProject.project.student_name}</p>
                    <p className="text-sm text-gray-600">{selectedProject.project.student_email}</p>
                  </div>

                  {selectedProject.project.supervisor_name && (
                    <div>
                      <h3 className="font-semibold text-gray-700 mb-2">Encadrant</h3>
                      <p className="text-gray-900">{selectedProject.project.supervisor_name}</p>
                      <p className="text-sm text-gray-600">{selectedProject.project.supervisor_email}</p>
                    </div>
                  )}
                </div>

                {selectedProject.project.company_name && (
                  <div>
                    <h3 className="font-semibold text-gray-700 mb-2">Entreprise</h3>
                    <p className="text-gray-900">{selectedProject.project.company_name}</p>
                    {selectedProject.project.company_supervisor && (
                      <p className="text-sm text-gray-600">Encadrant: {selectedProject.project.company_supervisor}</p>
                    )}
                  </div>
                )}
              </div>

              {/* Schedule Defense Form */}
              {modalMode === 'schedule' && (
                <form onSubmit={handleScheduleDefense} className="space-y-4 border-t pt-6">
                  <h3 className="text-lg font-bold text-gray-900">Programmer la Soutenance</h3>
                  
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Date et heure *
                    </label>
                    <input
                      type="datetime-local"
                      value={defenseForm.defenseDate}
                      onChange={(e) => setDefenseForm({ ...defenseForm, defenseDate: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Salle
                    </label>
                    <input
                      type="text"
                      value={defenseForm.defenseRoom}
                      onChange={(e) => setDefenseForm({ ...defenseForm, defenseRoom: e.target.value })}
                      placeholder="Ex: Salle A-101"
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                    />
                  </div>

                  <button
                    type="submit"
                    className="w-full bg-[#005B9A] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[#004875] transition-colors"
                  >
                    Programmer
                  </button>
                </form>
              )}

              {/* Jury Management */}
              {modalMode === 'jury' && (
                <div className="space-y-6 border-t pt-6">
                  <h3 className="text-lg font-bold text-gray-900">Jury de Soutenance</h3>

                  {/* Current Jury */}
                  {selectedProject.jury && selectedProject.jury.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="font-semibold text-gray-700">Membres actuels</h4>
                      {selectedProject.jury.map((member) => (
                        <div key={member.id} className="flex items-center justify-between p-4 border border-gray-200 rounded-lg">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                                member.role === 'president' ? 'bg-purple-100 text-purple-700' :
                                member.role === 'supervisor' ? 'bg-blue-100 text-blue-700' :
                                'bg-green-100 text-green-700'
                              }`}>
                                {member.role === 'president' ? 'Président' :
                                 member.role === 'supervisor' ? 'Encadrant' :
                                 'Examinateur'}
                              </span>
                            </div>
                            <p className="font-semibold text-gray-900">{member.teacher_name}</p>
                            <p className="text-sm text-gray-600">{member.teacher_email}</p>
                            {member.grade && (
                              <p className="text-sm text-[#005B9A] mt-2 font-semibold">Note: {member.grade}/20</p>
                            )}
                          </div>
                          <button
                            onClick={() => handleRemoveJuryMember(member.id)}
                            className="text-red-600 hover:bg-red-50 p-2 rounded-lg transition-colors"
                          >
                            <XCircle className="w-5 h-5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Add Jury Member */}
                  {selectedProject.jury && selectedProject.jury.length < 3 && (
                    <form onSubmit={handleAssignJury} className="space-y-4 border-t pt-4">
                      <h4 className="font-semibold text-gray-700">Ajouter un membre</h4>
                      
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Enseignant *
                        </label>
                        <select
                          value={juryForm.teacherId}
                          onChange={(e) => setJuryForm({ ...juryForm, teacherId: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                          required
                        >
                          <option value="">Sélectionner un enseignant</option>
                          {supervisors.map((sup) => (
                            <option key={sup.id} value={sup.id}>
                              {sup.name} ({sup.current_students} étudiants)
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Rôle *
                        </label>
                        <select
                          value={juryForm.role}
                          onChange={(e) => setJuryForm({ ...juryForm, role: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                          required
                        >
                          <option value="president">Président</option>
                          <option value="supervisor">Encadrant</option>
                          <option value="examiner">Examinateur</option>
                        </select>
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-[#005B9A] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[#004875] transition-colors"
                      >
                        Ajouter au jury
                      </button>
                    </form>
                  )}

                  {/* Submit Grades */}
                  {selectedProject.jury && selectedProject.jury.length > 0 && (
                    <form onSubmit={handleSubmitGrade} className="space-y-4 border-t pt-4">
                      <h4 className="font-semibold text-gray-700">Soumettre une note</h4>
                      
                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Membre du jury *
                        </label>
                        <select
                          value={gradeForm.juryId}
                          onChange={(e) => setGradeForm({ ...gradeForm, juryId: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                          required
                        >
                          <option value="">Sélectionner un membre</option>
                          {selectedProject.jury.map((member) => (
                            <option key={member.id} value={member.id}>
                              {member.teacher_name} ({member.role})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Note (0-20) *
                        </label>
                        <input
                          type="number"
                          min="0"
                          max="20"
                          step="0.5"
                          value={gradeForm.grade}
                          onChange={(e) => setGradeForm({ ...gradeForm, grade: e.target.value })}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-sm font-semibold text-gray-700 mb-2">
                          Commentaires
                        </label>
                        <textarea
                          value={gradeForm.comments}
                          onChange={(e) => setGradeForm({ ...gradeForm, comments: e.target.value })}
                          rows={3}
                          className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A]"
                          placeholder="Commentaires optionnels..."
                        />
                      </div>

                      <button
                        type="submit"
                        className="w-full bg-green-600 text-white px-6 py-3 rounded-lg font-semibold hover:bg-green-700 transition-colors"
                      >
                        Soumettre la note
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPFEManagement;
