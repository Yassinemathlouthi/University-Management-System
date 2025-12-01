import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { 
  Users, 
  Filter, 
  Search, 
  CheckCircle, 
  XCircle, 
  Clock,
  TrendingUp,
  FileText,
  AlertCircle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  MessageSquare,
  Award
} from 'lucide-react';
import specialtyRequestService from '../services/specialtyRequestService';

const AdminSpecialtyRequests = () => {
  const { user } = useAuth();
  
  // State
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [statistics, setStatistics] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  
  // Pagination
  const [page, setPage] = useState(1);
  const [pageSize] = useState(25);
  const [total, setTotal] = useState(0);
  
  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [academicYearFilter, setAcademicYearFilter] = useState('');
  
  // UI State
  const [expandedRequestId, setExpandedRequestId] = useState(null);
  const [evaluationModal, setEvaluationModal] = useState(null);
  const [evaluationComments, setEvaluationComments] = useState('');
  const [submittingEvaluation, setSubmittingEvaluation] = useState(false);

  useEffect(() => {
    loadData();
  }, [page, statusFilter, departmentFilter, academicYearFilter]);

  useEffect(() => {
    // Debounce search
    const timer = setTimeout(() => {
      if (page === 1) {
        loadData();
      } else {
        setPage(1);
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [searchTerm]);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = {
        page,
        pageSize,
        ...(searchTerm && { search: searchTerm }),
        ...(statusFilter && { status: statusFilter }),
        ...(departmentFilter && { departmentId: departmentFilter }),
        ...(academicYearFilter && { academicYear: academicYearFilter })
      };

      const [requestsData, statsData] = await Promise.all([
        specialtyRequestService.getAllRequests(params),
        specialtyRequestService.getStatistics(params).catch(() => null)
      ]);

      setRequests(requestsData.data);
      setTotal(requestsData.total);
      setStatistics(statsData);
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Erreur lors du chargement des demandes.');
    } finally {
      setLoading(false);
    }
  };

  const handleApproveFirst = async () => {
    if (!evaluationModal) return;

    setSubmittingEvaluation(true);
    setError(null);
    setSuccess(null);

    try {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
      const response = await fetch(`${API_BASE_URL}/specialty-selection/requests/${evaluationModal.id}/approve-first`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ comments: evaluationComments || null })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to approve');
      }

      setSuccess(`1er choix approuvé - Étudiant assigné à ${evaluationModal.preferred_program_name}`);
      setEvaluationModal(null);
      setEvaluationComments('');
      await loadData();
    } catch (err) {
      console.error('Approve first error:', err);
      setError(err.message || 'Erreur lors de l\'approbation du 1er choix.');
    } finally {
      setSubmittingEvaluation(false);
    }
  };

  const handleAutoAssignSecond = async () => {
    if (!evaluationModal) return;

    if (!evaluationModal.alternate_program_name) {
      setError('Aucune spécialité alternative spécifiée. Impossible d\'auto-assigner.');
      return;
    }

    if (!confirm(`Confirmer le rejet du 1er choix et l'assignation automatique à ${evaluationModal.alternate_program_name}?`)) {
      return;
    }

    setSubmittingEvaluation(true);
    setError(null);
    setSuccess(null);

    try {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
      const response = await fetch(`${API_BASE_URL}/specialty-selection/requests/${evaluationModal.id}/approve-second`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ comments: evaluationComments || null })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to auto-assign');
      }

      setSuccess(`1er choix rejeté - Étudiant AUTOMATIQUEMENT assigné à ${evaluationModal.alternate_program_name}`);
      setEvaluationModal(null);
      setEvaluationComments('');
      await loadData();
    } catch (err) {
      console.error('Auto-assign second error:', err);
      setError(err.message || 'Erreur lors de l\'assignation automatique.');
    } finally {
      setSubmittingEvaluation(false);
    }
  };

  const handleRejectBoth = async () => {
    if (!evaluationModal) return;

    if (!confirm('Confirmer le rejet des deux choix? L\'étudiant devra soumettre une nouvelle demande.')) {
      return;
    }

    setSubmittingEvaluation(true);
    setError(null);
    setSuccess(null);

    try {
      const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
      const response = await fetch(`${API_BASE_URL}/specialty-selection/requests/${evaluationModal.id}/reject-both`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ comments: evaluationComments || null })
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to reject');
      }

      setSuccess('Les deux choix ont été rejetés. L\'étudiant doit soumettre une nouvelle demande.');
      setEvaluationModal(null);
      setEvaluationComments('');
      await loadData();
    } catch (err) {
      console.error('Reject both error:', err);
      setError(err.message || 'Erreur lors du rejet des deux choix.');
    } finally {
      setSubmittingEvaluation(false);
    }
  };

  const openEvaluationModal = (request) => {
    setEvaluationModal(request);
    setEvaluationComments('');
  };

  const closeEvaluationModal = () => {
    setEvaluationModal(null);
    setEvaluationComments('');
  };

  const toggleExpand = (requestId) => {
    setExpandedRequestId(expandedRequestId === requestId ? null : requestId);
  };

  if (loading && requests.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <RefreshCw className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Chargement...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Gestion des Demandes de Spécialité
        </h1>
        <p className="text-gray-600">
          Évaluez et approuvez les demandes de spécialité des étudiants
        </p>
      </div>

      {/* Alerts */}
      {error && (
        <div className="mb-6 bg-red-50 border border-red-200 text-red-800 px-4 py-3 rounded-lg flex items-start">
          <XCircle className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {success && (
        <div className="mb-6 bg-green-50 border border-green-200 text-green-800 px-4 py-3 rounded-lg flex items-start">
          <CheckCircle className="w-5 h-5 mr-2 flex-shrink-0 mt-0.5" />
          <span>{success}</span>
        </div>
      )}

      {/* Statistics Cards */}
      {statistics && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
          <div className="bg-white rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600">Total</p>
                <p className="text-2xl font-bold text-gray-900">
                  {statistics.overall?.total_requests || 0}
                </p>
              </div>
              <Users className="w-8 h-8 text-gray-400" />
            </div>
          </div>

          <div className="bg-yellow-50 rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-yellow-700">En attente</p>
                <p className="text-2xl font-bold text-yellow-900">
                  {statistics.overall?.pending_count || 0}
                </p>
              </div>
              <Clock className="w-8 h-8 text-yellow-400" />
            </div>
          </div>

          <div className="bg-blue-50 rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-blue-700">En examen</p>
                <p className="text-2xl font-bold text-blue-900">
                  {statistics.overall?.under_review_count || 0}
                </p>
              </div>
              <FileText className="w-8 h-8 text-blue-400" />
            </div>
          </div>

          <div className="bg-green-50 rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-green-700">Approuvées</p>
                <p className="text-2xl font-bold text-green-900">
                  {statistics.overall?.approved_count || 0}
                </p>
              </div>
              <CheckCircle className="w-8 h-8 text-green-400" />
            </div>
          </div>

          <div className="bg-purple-50 rounded-lg shadow p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-purple-700">Moyenne GPA</p>
                <p className="text-2xl font-bold text-purple-900">
                  {statistics.overall?.avg_gpa ? parseFloat(statistics.overall.avg_gpa).toFixed(2) : 'N/A'}
                </p>
              </div>
              <TrendingUp className="w-8 h-8 text-purple-400" />
            </div>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <div className="flex items-center mb-4">
          <Filter className="w-5 h-5 text-gray-600 mr-2" />
          <h3 className="font-semibold text-gray-900">Filtres</h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
            <input
              type="text"
              placeholder="Rechercher étudiant..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          {/* Status Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          >
            <option value="">Tous les statuts</option>
            <option value="pending">En attente</option>
            <option value="under_review">En examen</option>
            <option value="approved">Approuvées</option>
            <option value="rejected">Rejetées</option>
            <option value="cancelled">Annulées</option>
          </select>

          {/* Academic Year Filter */}
          <input
            type="text"
            placeholder="Année académique (ex: 2024-2025)"
            value={academicYearFilter}
            onChange={(e) => setAcademicYearFilter(e.target.value)}
            className="px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />

          {/* Reset Button */}
          <button
            onClick={() => {
              setSearchTerm('');
              setStatusFilter('');
              setDepartmentFilter('');
              setAcademicYearFilter('');
            }}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition"
          >
            Réinitialiser
          </button>
        </div>
      </div>

      {/* Requests List */}
      <div className="bg-white rounded-lg shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gray-50 border-b">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Étudiant
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Spécialité Préférée
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  GPA
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Statut
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Date
                </th>
                <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="bg-white divide-y divide-gray-200">
              {requests.length === 0 ? (
                <tr>
                  <td colSpan="6" className="px-6 py-12 text-center text-gray-500">
                    <AlertCircle className="w-12 h-12 mx-auto mb-3 text-gray-400" />
                    <p>Aucune demande trouvée</p>
                  </td>
                </tr>
              ) : (
                requests.map(request => (
                  <React.Fragment key={request.id}>
                    <tr className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div>
                          <div className="font-medium text-gray-900">{request.student_name}</div>
                          <div className="text-sm text-gray-500">{request.student_email}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm">
                          <div className="font-medium text-gray-900">{request.preferred_program_name}</div>
                          {request.alternate_program_name && (
                            <div className="text-gray-500 text-xs mt-1">
                              Alt: {request.alternate_program_name}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`font-semibold ${request.current_gpa >= 10 ? 'text-green-600' : 'text-red-600'}`}>
                          {request.current_gpa.toFixed(2)}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                          request.status === 'approved' ? 'bg-green-100 text-green-800' :
                          request.status === 'rejected' ? 'bg-red-100 text-red-800' :
                          request.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                          request.status === 'under_review' ? 'bg-blue-100 text-blue-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {specialtyRequestService.getStatusLabel(request.status)}
                        </span>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-500">
                        {new Date(request.submission_date).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-6 py-4 text-right space-x-2">
                        <button
                          onClick={() => toggleExpand(request.id)}
                          className="text-blue-600 hover:text-blue-800 p-1"
                          title="Détails"
                        >
                          {expandedRequestId === request.id ? (
                            <ChevronUp className="w-5 h-5" />
                          ) : (
                            <ChevronDown className="w-5 h-5" />
                          )}
                        </button>
                        
                        {specialtyRequestService.canEvaluateRequest(request) && (
                          <button
                            onClick={() => openEvaluationModal(request)}
                            className="text-purple-600 hover:text-purple-800 p-1"
                            title="Évaluer"
                          >
                            <MessageSquare className="w-5 h-5" />
                          </button>
                        )}
                      </td>
                    </tr>

                    {/* Expanded Details */}
                    {expandedRequestId === request.id && (
                      <tr>
                        <td colSpan="6" className="px-6 py-4 bg-gray-50">
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            {/* Left Column */}
                            <div className="space-y-4">
                              <div>
                                <h4 className="font-semibold text-gray-900 mb-2">Informations</h4>
                                <dl className="space-y-2 text-sm">
                                  <div className="flex justify-between">
                                    <dt className="text-gray-600">Département:</dt>
                                    <dd className="font-medium">{request.current_department_name}</dd>
                                  </div>
                                  <div className="flex justify-between">
                                    <dt className="text-gray-600">Programme actuel:</dt>
                                    <dd className="font-medium">{request.current_program_name}</dd>
                                  </div>
                                  <div className="flex justify-between">
                                    <dt className="text-gray-600">Niveau:</dt>
                                    <dd className="font-medium">{request.current_level_name}</dd>
                                  </div>
                                  <div className="flex justify-between">
                                    <dt className="text-gray-600">Année académique:</dt>
                                    <dd className="font-medium">{request.academic_year}</dd>
                                  </div>
                                </dl>
                              </div>

                              {request.student_comments && (
                                <div>
                                  <h4 className="font-semibold text-gray-900 mb-2">Commentaires de l'étudiant</h4>
                                  <p className="text-sm text-gray-700 italic">
                                    "{request.student_comments}"
                                  </p>
                                </div>
                              )}
                            </div>

                            {/* Right Column */}
                            <div className="space-y-4">
                              {request.key_subjects_grades && (
                                <div>
                                  <h4 className="font-semibold text-gray-900 mb-2 flex items-center">
                                    <Award className="w-4 h-4 mr-2" />
                                    Matières Clés
                                  </h4>
                                  <div className="space-y-2">
                                    {Object.entries(request.key_subjects_grades).map(([subject, grade]) => (
                                      <div key={subject} className="flex justify-between text-sm">
                                        <span className="text-gray-600">{subject}:</span>
                                        <span className="font-medium">{grade}/20</span>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {request.assigned_program_name && (
                                <div className="bg-green-50 border border-green-200 rounded p-3">
                                  <h4 className="font-semibold text-green-900 mb-1 text-sm">Spécialité Assignée</h4>
                                  <p className="text-green-800">{request.assigned_program_name}</p>
                                  {request.decision_date && (
                                    <p className="text-xs text-green-700 mt-1">
                                      {new Date(request.decision_date).toLocaleDateString('fr-FR')}
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {total > pageSize && (
          <div className="px-6 py-4 border-t flex items-center justify-between">
            <div className="text-sm text-gray-700">
              Affichage {(page - 1) * pageSize + 1} à {Math.min(page * pageSize, total)} sur {total} résultats
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Précédent
              </button>
              <button
                onClick={() => setPage(p => p + 1)}
                disabled={page * pageSize >= total}
                className="px-4 py-2 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Suivant
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Evaluation Modal */}
      {evaluationModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h3 className="text-xl font-bold text-gray-900 mb-4">
                Évaluer la Demande
              </h3>

              {/* Student Info */}
              <div className="bg-gray-50 rounded-lg p-4 mb-6">
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-gray-600">Étudiant:</span>
                    <p className="font-medium">{evaluationModal.student_name}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">GPA:</span>
                    <p className={`font-semibold ${evaluationModal.current_gpa >= 10 ? 'text-green-600' : 'text-red-600'}`}>
                      {evaluationModal.current_gpa.toFixed(2)} / 20
                    </p>
                  </div>
                  <div>
                    <span className="text-gray-600">Préférée:</span>
                    <p className="font-medium">{evaluationModal.preferred_program_name}</p>
                  </div>
                  <div>
                    <span className="text-gray-600">Alternative:</span>
                    <p className="font-medium">{evaluationModal.alternate_program_name || 'Aucune'}</p>
                  </div>
                </div>
              </div>

              {/* Comments */}
              <div className="mb-6">
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Commentaires (optionnel)
                </label>
                <textarea
                  value={evaluationComments}
                  onChange={(e) => setEvaluationComments(e.target.value)}
                  rows={4}
                  placeholder="Ajoutez des commentaires pour l'étudiant..."
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                />
              </div>

              {/* Auto-Assignment Info Banner */}
              <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <div className="flex items-start">
                  <AlertCircle className="w-5 h-5 text-blue-600 mr-3 flex-shrink-0 mt-0.5" />
                  <div className="text-sm text-blue-900">
                    <p className="font-semibold mb-1">⚡ Assignation Automatique</p>
                    <p>
                      Si vous rejetez le 1er choix et que l'étudiant a une alternative, il sera <strong>automatiquement assigné</strong> sans intervention manuelle. 
                      {!evaluationModal.alternate_program_name && (
                        <span className="text-orange-700 font-medium"> (Aucune alternative spécifiée - Rejet complet uniquement)</span>
                      )}
                    </p>
                  </div>
                </div>
              </div>

              {/* Actions */}
              <div className="space-y-3">
                <button
                  onClick={handleApproveFirst}
                  disabled={submittingEvaluation}
                  className="w-full bg-green-600 text-white py-3 rounded-lg font-medium hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {submittingEvaluation ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <CheckCircle className="w-5 h-5 mr-2" />
                      ✅ Approuver 1er Choix ({evaluationModal.preferred_program_name})
                    </>
                  )}
                </button>

                {evaluationModal.alternate_program_name && (
                  <button
                    onClick={handleAutoAssignSecond}
                    disabled={submittingEvaluation}
                    className="w-full bg-orange-600 text-white py-3 rounded-lg font-medium hover:bg-orange-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                  >
                    {submittingEvaluation ? (
                      <RefreshCw className="w-5 h-5 animate-spin" />
                    ) : (
                      <>
                        <AlertCircle className="w-5 h-5 mr-2" />
                        ⚡ Rejeter 1er & Auto-Assigner 2nd ({evaluationModal.alternate_program_name})
                      </>
                    )}
                  </button>
                )}

                <button
                  onClick={handleRejectBoth}
                  disabled={submittingEvaluation}
                  className="w-full bg-red-600 text-white py-3 rounded-lg font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {submittingEvaluation ? (
                    <RefreshCw className="w-5 h-5 animate-spin" />
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 mr-2" />
                      ❌ Rejeter les Deux Choix
                    </>
                  )}
                </button>

                <button
                  onClick={closeEvaluationModal}
                  disabled={submittingEvaluation}
                  className="w-full px-6 py-3 border-2 border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed font-medium"
                >
                  Annuler
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminSpecialtyRequests;
