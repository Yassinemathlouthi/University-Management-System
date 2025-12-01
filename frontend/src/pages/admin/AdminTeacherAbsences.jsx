import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  User,
  CheckCircle,
  XCircle,
  AlertCircle,
  Filter,
  Search,
  RefreshCw,
  FileText,
  Users,
  MessageSquare
} from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const STATUS_COLORS = {
  pending: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  approved: 'bg-green-100 text-green-800 border-green-300',
  rejected: 'bg-red-100 text-red-800 border-red-300'
};

const STATUS_LABELS = {
  pending: 'En attente',
  approved: 'Approuvée',
  rejected: 'Rejetée'
};

function AdminTeacherAbsences() {
  const [absences, setAbsences] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState('pending');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAbsence, setSelectedAbsence] = useState(null);
  const [showReviewModal, setShowReviewModal] = useState(false);
  const [reviewForm, setReviewForm] = useState({
    status: 'approved',
    comments: '',
    replacement_teacher_id: ''
  });
  const [teachers, setTeachers] = useState([]);
  const [submitting, setSubmitting] = useState(false);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0
  });

  useEffect(() => {
    loadAbsences();
    loadTeachers();
  }, [filterStatus, pagination.page]);

  const loadAbsences = async () => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const params = new URLSearchParams({
        page: pagination.page,
        limit: pagination.limit
      });

      if (filterStatus) {
        params.append('status', filterStatus);
      }

      const response = await axios.get(
        `${API_URL}/api/teacher-absences?${params}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      setAbsences(response.data.data || []);
      setPagination(prev => ({
        ...prev,
        total: response.data.total || 0
      }));
    } catch (error) {
      console.error('Error loading absences:', error);
      toast.error('Erreur lors du chargement des absences');
    } finally {
      setLoading(false);
    }
  };

  const loadTeachers = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(
        `${API_URL}/api/schedules/admin/teachers`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      setTeachers(response.data || []);
    } catch (error) {
      console.error('Error loading teachers:', error);
    }
  };

  const handleReview = (absence) => {
    setSelectedAbsence(absence);
    setReviewForm({
      status: 'approved',
      comments: '',
      replacement_teacher_id: ''
    });
    setShowReviewModal(true);
  };

  const submitReview = async () => {
    if (!selectedAbsence) return;

    setSubmitting(true);
    try {
      const token = localStorage.getItem('accessToken');
      await axios.patch(
        `${API_URL}/api/teacher-absences/${selectedAbsence.id}/status`,
        reviewForm,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      toast.success(`Absence ${reviewForm.status === 'approved' ? 'approuvée' : 'rejetée'} avec succès`);
      setShowReviewModal(false);
      setSelectedAbsence(null);
      loadAbsences();
    } catch (error) {
      console.error('Error reviewing absence:', error);
      toast.error('Erreur lors du traitement de l\'absence');
    } finally {
      setSubmitting(false);
    }
  };

  const filteredAbsences = absences.filter(absence => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      absence.teacherName?.toLowerCase().includes(query) ||
      absence.reason?.toLowerCase().includes(query)
    );
  });

  const totalPages = Math.ceil(pagination.total / pagination.limit);

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-indigo-600 to-purple-600 rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Gestion des Absences</h1>
              <p className="text-indigo-100">Traitement des demandes d'absence des enseignants</p>
            </div>
            <Calendar className="w-16 h-16 opacity-80" />
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">En attente</p>
                <p className="text-2xl font-bold text-yellow-600">
                  {absences.filter(a => a.status === 'pending').length}
                </p>
              </div>
              <AlertCircle className="w-10 h-10 text-yellow-600 opacity-50" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Approuvées</p>
                <p className="text-2xl font-bold text-green-600">
                  {absences.filter(a => a.status === 'approved').length}
                </p>
              </div>
              <CheckCircle className="w-10 h-10 text-green-600 opacity-50" />
            </div>
          </div>
          <div className="bg-white rounded-lg shadow p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Rejetées</p>
                <p className="text-2xl font-bold text-red-600">
                  {absences.filter(a => a.status === 'rejected').length}
                </p>
              </div>
              <XCircle className="w-10 h-10 text-red-600 opacity-50" />
            </div>
          </div>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-lg shadow p-4">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Filter className="w-5 h-5 text-gray-600" />
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
              >
                <option value="">Tous les statuts</option>
                <option value="pending">En attente</option>
                <option value="approved">Approuvées</option>
                <option value="rejected">Rejetées</option>
              </select>
            </div>

            <div className="flex-1">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  placeholder="Rechercher par enseignant ou raison..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            </div>

            <button
              onClick={loadAbsences}
              className="flex items-center gap-2 px-4 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700"
            >
              <RefreshCw className="w-4 h-4" />
              Actualiser
            </button>
          </div>
        </div>

        {/* Absences List */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          {loading ? (
            <div className="flex items-center justify-center p-12">
              <RefreshCw className="w-8 h-8 animate-spin text-indigo-600" />
            </div>
          ) : filteredAbsences.length === 0 ? (
            <div className="text-center p-12">
              <AlertCircle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">Aucune absence trouvée</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Enseignant</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Raison</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Document</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Remplaçant</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredAbsences.map((absence) => (
                    <tr key={absence.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <User className="w-5 h-5 text-gray-400" />
                          <span className="font-medium">{absence.teacherName}</span>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2 text-sm text-gray-600">
                          <Clock className="w-4 h-4" />
                          {new Date(absence.absenceDate).toLocaleDateString('fr-FR')}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <p className="text-sm text-gray-900 line-clamp-2">{absence.reason}</p>
                      </td>
                      <td className="px-6 py-4">
                        {absence.attachmentUrl ? (
                          <a
                            href={absence.attachmentUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 text-sm"
                          >
                            <FileText className="w-4 h-4" />
                            Voir
                          </a>
                        ) : (
                          <span className="text-sm text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full border ${STATUS_COLORS[absence.status]}`}>
                          {STATUS_LABELS[absence.status]}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        {absence.replacementTeacherId ? (
                          <div className="flex items-center gap-2 text-sm text-gray-600">
                            <Users className="w-4 h-4" />
                            <span>Assigné</span>
                          </div>
                        ) : (
                          <span className="text-sm text-gray-400">-</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {absence.status === 'pending' ? (
                          <button
                            onClick={() => handleReview(absence)}
                            className="text-indigo-600 hover:text-indigo-800 font-medium text-sm"
                          >
                            Traiter
                          </button>
                        ) : (
                          <button
                            onClick={() => {
                              setSelectedAbsence(absence);
                              setShowReviewModal(true);
                              setReviewForm({ status: absence.status, comments: absence.reviewComments || '', replacement_teacher_id: absence.replacementTeacherId || '' });
                            }}
                            className="text-gray-600 hover:text-gray-800 font-medium text-sm"
                          >
                            Détails
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between bg-white rounded-lg shadow px-6 py-4">
            <p className="text-sm text-gray-700">
              Page <span className="font-medium">{pagination.page}</span> sur <span className="font-medium">{totalPages}</span>
              {' • '}
              <span className="font-medium">{pagination.total}</span> résultats
            </p>
            <div className="flex gap-2">
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                disabled={pagination.page === 1}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Précédent
              </button>
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page >= totalPages}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Suivant
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Review Modal */}
      {showReviewModal && selectedAbsence && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-2xl font-bold text-gray-900">Traiter l'absence</h2>
            </div>

            <div className="p-6 space-y-6">
              {/* Absence Details */}
              <div className="bg-gray-50 rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <User className="w-5 h-5 text-gray-600" />
                  <span className="font-semibold">Enseignant:</span>
                  <span>{selectedAbsence.teacherName}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="w-5 h-5 text-gray-600" />
                  <span className="font-semibold">Date:</span>
                  <span>{new Date(selectedAbsence.absenceDate).toLocaleDateString('fr-FR')}</span>
                </div>
                <div className="flex items-start gap-2">
                  <FileText className="w-5 h-5 text-gray-600 mt-1" />
                  <div>
                    <span className="font-semibold">Raison:</span>
                    <p className="text-gray-700 mt-1">{selectedAbsence.reason}</p>
                  </div>
                </div>
                {selectedAbsence.attachmentUrl && (
                  <div className="flex items-center gap-2">
                    <FileText className="w-5 h-5 text-gray-600" />
                    <span className="font-semibold">Document joint:</span>
                    <a
                      href={selectedAbsence.attachmentUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-indigo-600 hover:text-indigo-800 underline"
                    >
                      Voir le document
                    </a>
                  </div>
                )}
              </div>

              {/* Review Form */}
              {selectedAbsence.status === 'pending' && (
                <>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Décision *
                    </label>
                    <div className="grid grid-cols-2 gap-3">
                      <button
                        onClick={() => setReviewForm(prev => ({ ...prev, status: 'approved' }))}
                        className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 transition ${
                          reviewForm.status === 'approved'
                            ? 'border-green-500 bg-green-50 text-green-700'
                            : 'border-gray-300 hover:border-green-300'
                        }`}
                      >
                        <CheckCircle className="w-5 h-5" />
                        Approuver
                      </button>
                      <button
                        onClick={() => setReviewForm(prev => ({ ...prev, status: 'rejected' }))}
                        className={`flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 transition ${
                          reviewForm.status === 'rejected'
                            ? 'border-red-500 bg-red-50 text-red-700'
                            : 'border-gray-300 hover:border-red-300'
                        }`}
                      >
                        <XCircle className="w-5 h-5" />
                        Rejeter
                      </button>
                    </div>
                  </div>

                  {reviewForm.status === 'approved' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Enseignant remplaçant (optionnel)
                      </label>
                      <select
                        value={reviewForm.replacement_teacher_id}
                        onChange={(e) => setReviewForm(prev => ({ ...prev, replacement_teacher_id: e.target.value }))}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                      >
                        <option value="">Aucun remplaçant</option>
                        {teachers.filter(t => t.user_id !== selectedAbsence.teacherId).map(teacher => (
                          <option key={teacher.user_id} value={teacher.user_id}>
                            {teacher.first_name} {teacher.last_name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Commentaires {reviewForm.status === 'rejected' && '(obligatoire pour rejet)'}
                    </label>
                    <textarea
                      value={reviewForm.comments}
                      onChange={(e) => setReviewForm(prev => ({ ...prev, comments: e.target.value }))}
                      rows={4}
                      placeholder="Ajouter un commentaire..."
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </>
              )}

              {/* Read-only for processed absences */}
              {selectedAbsence.status !== 'pending' && (
                <div className="space-y-4">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold">Statut:</span>
                    <span className={`inline-flex px-3 py-1 text-xs font-semibold rounded-full border ${STATUS_COLORS[selectedAbsence.status]}`}>
                      {STATUS_LABELS[selectedAbsence.status]}
                    </span>
                  </div>
                  {selectedAbsence.reviewComments && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <MessageSquare className="w-5 h-5 text-gray-600" />
                        <span className="font-semibold">Commentaires:</span>
                      </div>
                      <p className="text-gray-700 bg-gray-50 p-3 rounded-lg">{selectedAbsence.reviewComments}</p>
                    </div>
                  )}
                  {selectedAbsence.reviewedAt && (
                    <p className="text-sm text-gray-600">
                      Traité le {new Date(selectedAbsence.reviewedAt).toLocaleString('fr-FR')}
                    </p>
                  )}
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
              <button
                onClick={() => {
                  setShowReviewModal(false);
                  setSelectedAbsence(null);
                }}
                className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                {selectedAbsence.status === 'pending' ? 'Annuler' : 'Fermer'}
              </button>
              {selectedAbsence.status === 'pending' && (
                <button
                  onClick={submitReview}
                  disabled={submitting || (reviewForm.status === 'rejected' && !reviewForm.comments.trim())}
                  className="px-6 py-2 bg-indigo-600 text-white rounded-lg hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                >
                  {submitting && <RefreshCw className="w-4 h-4 animate-spin" />}
                  Confirmer
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default AdminTeacherAbsences;
