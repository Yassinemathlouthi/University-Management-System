import { useState, useEffect } from 'react';
import { CheckCircle, XCircle, Clock, FileText, Download } from 'lucide-react';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

export default function TeacherExcuseManagement() {
  const [excuses, setExcuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all'); // all, pending, approved, rejected
  const [selectedExcuse, setSelectedExcuse] = useState(null);
  const [reviewComment, setReviewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const user = JSON.parse(localStorage.getItem('user') || '{}');

  useEffect(() => {
    fetchExcuses();
  }, []);

  const fetchExcuses = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('accessToken');
      
      const response = await axios.get(
        `${API_URL}/api/attendance/excuses/teacher/${user.id}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      setExcuses(response.data || []);
      setError(null);
    } catch (err) {
      console.error('Error fetching excuses:', err);
      setError('Erreur lors du chargement des demandes d\'excuse');
    } finally {
      setLoading(false);
    }
  };

  const handleReview = async (excuseId, status) => {
    try {
      setSubmitting(true);
      const token = localStorage.getItem('accessToken');
      
      await axios.patch(
        `${API_URL}/api/attendance/excuse/${excuseId}`,
        { status, comments: reviewComment },
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      
      // Refresh excuses
      await fetchExcuses();
      setSelectedExcuse(null);
      setReviewComment('');
      alert(`Demande ${status === 'approved' ? 'approuvée' : 'rejetée'} avec succès`);
    } catch (err) {
      console.error('Error reviewing excuse:', err);
      alert('Erreur lors du traitement de la demande');
    } finally {
      setSubmitting(false);
    }
  };

  const getStatusBadge = (status) => {
    const badges = {
      pending: { icon: Clock, color: 'bg-yellow-100 text-yellow-800', label: 'En attente' },
      approved: { icon: CheckCircle, color: 'bg-green-100 text-green-800', label: 'Approuvée' },
      rejected: { icon: XCircle, color: 'bg-red-100 text-red-800', label: 'Rejetée' }
    };
    const badge = badges[status] || badges.pending;
    const Icon = badge.icon;
    
    return (
      <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-medium ${badge.color}`}>
        <Icon className="w-4 h-4 mr-1" />
        {badge.label}
      </span>
    );
  };

  const filteredExcuses = excuses.filter(excuse => {
    if (filter === 'all') return true;
    return excuse.status === filter;
  });

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-3xl font-bold text-gray-900">Gestion des Demandes d'Excuse</h1>
          <p className="text-gray-600 mt-2">Examinez et traitez les demandes d'excuse de vos étudiants</p>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded mb-6">
            {error}
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-lg shadow mb-6 p-4">
          <div className="flex gap-4">
            <button
              onClick={() => setFilter('all')}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                filter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Toutes ({excuses.length})
            </button>
            <button
              onClick={() => setFilter('pending')}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                filter === 'pending'
                  ? 'bg-yellow-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              En attente ({excuses.filter(e => e.status === 'pending').length})
            </button>
            <button
              onClick={() => setFilter('approved')}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                filter === 'approved'
                  ? 'bg-green-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Approuvées ({excuses.filter(e => e.status === 'approved').length})
            </button>
            <button
              onClick={() => setFilter('rejected')}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                filter === 'rejected'
                  ? 'bg-red-600 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
              }`}
            >
              Rejetées ({excuses.filter(e => e.status === 'rejected').length})
            </button>
          </div>
        </div>

        {/* Excuses List */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          {filteredExcuses.length === 0 ? (
            <div className="text-center py-12">
              <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500 text-lg">Aucune demande d'excuse trouvée</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Étudiant</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Cours</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Période</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Raison</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Document</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {filteredExcuses.map((excuse) => (
                    <tr key={excuse.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div>
                          <div className="font-medium text-gray-900">
                            {excuse.first_name} {excuse.last_name}
                          </div>
                          <div className="text-sm text-gray-500">{excuse.student_number}</div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900">{excuse.course_name}</div>
                        <div className="text-xs text-gray-500">{excuse.course_code}</div>
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        {new Date(excuse.start_date).toLocaleDateString('fr-FR')}
                        {excuse.start_date !== excuse.end_date && (
                          <> - {new Date(excuse.end_date).toLocaleDateString('fr-FR')}</>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm text-gray-900 max-w-xs truncate" title={excuse.reason}>
                          {excuse.reason}
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        {excuse.document_path ? (
                          <a
                            href={`http://localhost:5012${excuse.document_path}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center text-blue-600 hover:text-blue-800"
                          >
                            <Download className="w-4 h-4 mr-1" />
                            Ouvrir
                          </a>
                        ) : (
                          <span className="text-gray-400 text-sm">Aucun</span>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        {getStatusBadge(excuse.status)}
                      </td>
                      <td className="px-6 py-4">
                        {excuse.status === 'pending' ? (
                          <div className="flex gap-2">
                            <button
                              onClick={() => setSelectedExcuse(excuse)}
                              className="text-blue-600 hover:text-blue-800 font-medium text-sm"
                            >
                              Examiner
                            </button>
                          </div>
                        ) : (
                          <div className="text-sm text-gray-500">
                            {excuse.reviewer_first_name && (
                              <div>Par: {excuse.reviewer_first_name} {excuse.reviewer_last_name}</div>
                            )}
                            {excuse.reviewed_at && (
                              <div className="text-xs">
                                {new Date(excuse.reviewed_at).toLocaleDateString('fr-FR')}
                              </div>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Review Modal */}
      {selectedExcuse && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <h2 className="text-2xl font-bold mb-4">Examiner la demande d'excuse</h2>
              
              <div className="space-y-4 mb-6">
                <div>
                  <label className="text-sm font-medium text-gray-700">Étudiant</label>
                  <p className="text-gray-900">
                    {selectedExcuse.first_name} {selectedExcuse.last_name} ({selectedExcuse.student_number})
                  </p>
                </div>
                
                <div>
                  <label className="text-sm font-medium text-gray-700">Cours</label>
                  <p className="text-gray-900">{selectedExcuse.course_name}</p>
                </div>
                
                <div>
                  <label className="text-sm font-medium text-gray-700">Période d'absence</label>
                  <p className="text-gray-900">
                    Du {new Date(selectedExcuse.start_date).toLocaleDateString('fr-FR')}
                    {selectedExcuse.start_date !== selectedExcuse.end_date && (
                      <> au {new Date(selectedExcuse.end_date).toLocaleDateString('fr-FR')}</>
                    )}
                  </p>
                </div>
                
                <div>
                  <label className="text-sm font-medium text-gray-700">Raison</label>
                  <p className="text-gray-900 whitespace-pre-wrap">{selectedExcuse.reason}</p>
                </div>
                
                {selectedExcuse.document_path && (
                  <div>
                    <label className="text-sm font-medium text-gray-700 block mb-2">Document justificatif</label>
                    <a
                      href={`http://localhost:5012${selectedExcuse.document_path}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center px-4 py-2 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 transition-colors"
                    >
                      <Download className="w-4 h-4 mr-2" />
                      Ouvrir le document
                    </a>
                  </div>
                )}
                
                <div>
                  <label className="text-sm font-medium text-gray-700 block mb-2">
                    Commentaire (optionnel)
                  </label>
                  <textarea
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    className="w-full border rounded-lg p-3 focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                    rows="3"
                    placeholder="Ajoutez un commentaire..."
                  />
                </div>
              </div>
              
              <div className="flex gap-3">
                <button
                  onClick={() => handleReview(selectedExcuse.id, 'approved')}
                  disabled={submitting}
                  className="flex-1 bg-green-600 text-white py-3 rounded-lg font-medium hover:bg-green-700 disabled:bg-gray-400 flex items-center justify-center"
                >
                  <CheckCircle className="w-5 h-5 mr-2" />
                  Approuver
                </button>
                <button
                  onClick={() => handleReview(selectedExcuse.id, 'rejected')}
                  disabled={submitting}
                  className="flex-1 bg-red-600 text-white py-3 rounded-lg font-medium hover:bg-red-700 disabled:bg-gray-400 flex items-center justify-center"
                >
                  <XCircle className="w-5 h-5 mr-2" />
                  Rejeter
                </button>
                <button
                  onClick={() => {
                    setSelectedExcuse(null);
                    setReviewComment('');
                  }}
                  disabled={submitting}
                  className="px-6 bg-gray-200 text-gray-800 py-3 rounded-lg font-medium hover:bg-gray-300 disabled:bg-gray-100"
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
}
