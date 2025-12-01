import React, { useState, useEffect } from 'react';
import {
  Calendar,
  FileText,
  Upload,
  AlertCircle,
  CheckCircle,
  XCircle,
  Clock,
  Send,
  RefreshCw,
  Eye
} from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const ABSENCE_REASONS = [
  { value: 'maladie', label: 'Maladie' },
  { value: 'formation', label: 'Formation professionnelle' },
  { value: 'conge_personnel', label: 'Congé personnel' },
  { value: 'urgence_familiale', label: 'Urgence familiale' },
  { value: 'autre', label: 'Autre' }
];

const STATUS_CONFIG = {
  pending: { label: 'En attente', color: 'bg-yellow-100 text-yellow-800 border-yellow-300', icon: Clock },
  approved: { label: 'Approuvée', color: 'bg-green-100 text-green-800 border-green-300', icon: CheckCircle },
  rejected: { label: 'Rejetée', color: 'bg-red-100 text-red-800 border-red-300', icon: XCircle }
};

function TeacherAbsenceRequest() {
  const [formData, setFormData] = useState({
    startDate: '',
    endDate: '',
    reason: '',
    description: '',
    file: null
  });
  const [loading, setLoading] = useState(false);
  const [requests, setRequests] = useState([]);
  const [loadingRequests, setLoadingRequests] = useState(true);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [showDetailsModal, setShowDetailsModal] = useState(false);

  useEffect(() => {
    loadMyRequests();
  }, []);

  const loadMyRequests = async () => {
    setLoadingRequests(true);
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(
        `${API_URL}/api/teacher-absences/me`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      setRequests(response.data || []);
    } catch (error) {
      console.error('Error loading requests:', error);
      toast.error('Erreur lors du chargement des demandes');
    } finally {
      setLoadingRequests(false);
    }
  };

  const handleInputChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      // Validate file size (max 5MB)
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Le fichier ne doit pas dépasser 5 Mo');
        return;
      }
      // Validate file type
      const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
      if (!allowedTypes.includes(file.type)) {
        toast.error('Format non autorisé. Utilisez PDF, JPG ou PNG');
        return;
      }
      setFormData(prev => ({ ...prev, file }));
    }
  };

  const validateForm = () => {
    if (!formData.startDate) {
      toast.error('Veuillez sélectionner une date de début');
      return false;
    }
    
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const startDate = new Date(formData.startDate);
    
    if (startDate < today) {
      toast.error('La date ne peut pas être dans le passé');
      return false;
    }

    if (formData.endDate) {
      const endDate = new Date(formData.endDate);
      if (endDate < startDate) {
        toast.error('La date de fin doit être après la date de début');
        return false;
      }
    }

    if (!formData.reason) {
      toast.error('Veuillez sélectionner un motif');
      return false;
    }

    if (!formData.description || formData.description.trim().length < 10) {
      toast.error('Veuillez fournir une description (minimum 10 caractères)');
      return false;
    }

    return true;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!validateForm()) return;

    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      
      // Build FormData for file upload
      const submitData = new FormData();
      submitData.append('absenceDate', formData.startDate);
      submitData.append('reason', formData.description.trim());
      
      if (formData.endDate) {
        submitData.append('endDate', formData.endDate);
      }
      
      if (formData.file) {
        submitData.append('document', formData.file);
      }

      await axios.post(
        `${API_URL}/api/teacher-absences`,
        submitData,
        {
          headers: { 
            'Authorization': `Bearer ${token}`,
            'Content-Type': 'multipart/form-data'
          }
        }
      );

      toast.success('Demande d\'absence soumise avec succès');
      
      // Reset form
      setFormData({
        startDate: '',
        endDate: '',
        reason: '',
        description: '',
        file: null
      });
      
      // Clear file input
      const fileInput = document.getElementById('file-upload');
      if (fileInput) fileInput.value = '';
      
      // Reload requests
      loadMyRequests();
    } catch (error) {
      console.error('Error submitting absence request:', error);
      toast.error(error.response?.data?.message || 'Erreur lors de la soumission');
    } finally {
      setLoading(false);
    }
  };

  const handleViewDetails = (request) => {
    setSelectedRequest(request);
    setShowDetailsModal(true);
  };

  const getTodayDate = () => {
    const today = new Date();
    return today.toISOString().split('T')[0];
  };

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-purple-600 to-indigo-600 rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Demande d'Absence</h1>
              <p className="text-purple-100">Soumettez une demande d'absence pour validation</p>
            </div>
            <Calendar className="w-16 h-16 opacity-80" />
          </div>
        </div>

        {/* Request Form */}
        <div className="bg-white rounded-lg shadow p-6">
          <h2 className="text-xl font-semibold text-gray-900 mb-6">Nouvelle Demande</h2>
          
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Start Date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Date de début <span className="text-red-500">*</span>
                </label>
                <input
                  type="date"
                  value={formData.startDate}
                  onChange={(e) => handleInputChange('startDate', e.target.value)}
                  min={getTodayDate()}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                  required
                />
              </div>

              {/* End Date */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Date de fin (optionnel - pour plusieurs jours)
                </label>
                <input
                  type="date"
                  value={formData.endDate}
                  onChange={(e) => handleInputChange('endDate', e.target.value)}
                  min={formData.startDate || getTodayDate()}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                />
              </div>
            </div>

            {/* Reason */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Motif <span className="text-red-500">*</span>
              </label>
              <select
                value={formData.reason}
                onChange={(e) => handleInputChange('reason', e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                required
              >
                <option value="">Sélectionner un motif</option>
                {ABSENCE_REASONS.map(reason => (
                  <option key={reason.value} value={reason.value}>
                    {reason.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Description */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Description <span className="text-red-500">*</span>
              </label>
              <textarea
                value={formData.description}
                onChange={(e) => handleInputChange('description', e.target.value)}
                rows="4"
                placeholder="Décrivez brièvement la raison de votre absence..."
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500"
                required
              />
              <p className="mt-1 text-sm text-gray-500">
                {formData.description.length} / 10 caractères minimum
              </p>
            </div>

            {/* File Upload */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Document justificatif (optionnel)
              </label>
              <div className="flex items-center gap-4">
                <label className="flex items-center gap-2 px-4 py-2 bg-gray-100 border border-gray-300 rounded-lg cursor-pointer hover:bg-gray-200">
                  <Upload className="w-5 h-5 text-gray-600" />
                  <span className="text-sm text-gray-700">
                    {formData.file ? formData.file.name : 'Choisir un fichier'}
                  </span>
                  <input
                    id="file-upload"
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                </label>
                {formData.file && (
                  <button
                    type="button"
                    onClick={() => {
                      setFormData(prev => ({ ...prev, file: null }));
                      const fileInput = document.getElementById('file-upload');
                      if (fileInput) fileInput.value = '';
                    }}
                    className="text-red-600 hover:text-red-800 text-sm"
                  >
                    Supprimer
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm text-gray-500">
                Formats acceptés: PDF, JPG, PNG (max 5 Mo)
              </p>
            </div>

            {/* Submit Button */}
            <div className="flex justify-end gap-4">
              <button
                type="button"
                onClick={() => {
                  setFormData({
                    startDate: '',
                    endDate: '',
                    reason: '',
                    description: '',
                    file: null
                  });
                  const fileInput = document.getElementById('file-upload');
                  if (fileInput) fileInput.value = '';
                }}
                className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Réinitialiser
              </button>
              <button
                type="submit"
                disabled={loading}
                className="flex items-center gap-2 px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {loading ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Envoi en cours...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Soumettre la demande
                  </>
                )}
              </button>
            </div>
          </form>
        </div>

        {/* Request History */}
        <div className="bg-white rounded-lg shadow p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold text-gray-900">Historique des Demandes</h2>
            <button
              onClick={loadMyRequests}
              className="flex items-center gap-2 px-4 py-2 text-purple-600 hover:bg-purple-50 rounded-lg"
            >
              <RefreshCw className="w-4 h-4" />
              Actualiser
            </button>
          </div>

          {loadingRequests ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="w-8 h-8 animate-spin text-purple-600" />
            </div>
          ) : requests.length === 0 ? (
            <div className="text-center py-12">
              <AlertCircle className="w-16 h-16 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-600">Aucune demande trouvée</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b border-gray-200">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date(s)</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Motif</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Statut</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Soumise le</th>
                    <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {requests.map((request) => {
                    const StatusIcon = STATUS_CONFIG[request.status]?.icon || Clock;
                    const statusConfig = STATUS_CONFIG[request.status] || STATUS_CONFIG.pending;
                    
                    return (
                      <tr key={request.id} className="hover:bg-gray-50">
                        <td className="px-6 py-4 text-sm text-gray-900">
                          {new Date(request.absence_date).toLocaleDateString('fr-FR')}
                          {request.end_date && (
                            <> - {new Date(request.end_date).toLocaleDateString('fr-FR')}</>
                          )}
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-900">
                          {ABSENCE_REASONS.find(r => r.value === request.reason)?.label || request.reason}
                        </td>
                        <td className="px-6 py-4">
                          <span className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-full border ${statusConfig.color}`}>
                            <StatusIcon className="w-3 h-3" />
                            {statusConfig.label}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-sm text-gray-500">
                          {new Date(request.created_at).toLocaleDateString('fr-FR')}
                        </td>
                        <td className="px-6 py-4">
                          <button
                            onClick={() => handleViewDetails(request)}
                            className="flex items-center gap-1 text-purple-600 hover:text-purple-800 font-medium text-sm"
                          >
                            <Eye className="w-4 h-4" />
                            Voir
                          </button>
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

      {/* Details Modal */}
      {showDetailsModal && selectedRequest && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="bg-gradient-to-r from-purple-600 to-indigo-600 p-6 text-white">
              <h2 className="text-2xl font-bold">Détails de la Demande</h2>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <span className="text-sm font-medium text-gray-600">Date(s)</span>
                  <p className="text-gray-900">
                    {new Date(selectedRequest.absence_date).toLocaleDateString('fr-FR')}
                    {selectedRequest.end_date && (
                      <> - {new Date(selectedRequest.end_date).toLocaleDateString('fr-FR')}</>
                    )}
                  </p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-600">Motif</span>
                  <p className="text-gray-900">
                    {ABSENCE_REASONS.find(r => r.value === selectedRequest.reason)?.label || selectedRequest.reason}
                  </p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-600">Statut</span>
                  <p>
                    <span className={`inline-flex items-center gap-1 px-3 py-1 text-xs font-semibold rounded-full border ${STATUS_CONFIG[selectedRequest.status].color}`}>
                      {STATUS_CONFIG[selectedRequest.status].label}
                    </span>
                  </p>
                </div>
                <div>
                  <span className="text-sm font-medium text-gray-600">Soumise le</span>
                  <p className="text-gray-900">
                    {new Date(selectedRequest.created_at).toLocaleDateString('fr-FR')}
                  </p>
                </div>
              </div>

              <div>
                <span className="text-sm font-medium text-gray-600">Description</span>
                <p className="text-gray-900 mt-1">{selectedRequest.description}</p>
              </div>

              {selectedRequest.attachment_url && (
                <div>
                  <span className="text-sm font-medium text-gray-600">Document joint</span>
                  <a
                    href={selectedRequest.attachment_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2 text-purple-600 hover:text-purple-800 mt-1"
                  >
                    <FileText className="w-4 h-4" />
                    Voir le document
                  </a>
                </div>
              )}

              {selectedRequest.status !== 'pending' && (
                <>
                  <div>
                    <span className="text-sm font-medium text-gray-600">Traité le</span>
                    <p className="text-gray-900">
                      {new Date(selectedRequest.reviewed_at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  {selectedRequest.comments && (
                    <div>
                      <span className="text-sm font-medium text-gray-600">Commentaire de l'administration</span>
                      <p className="text-gray-900 mt-1">{selectedRequest.comments}</p>
                    </div>
                  )}
                </>
              )}
            </div>

            <div className="p-6 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => {
                  setShowDetailsModal(false);
                  setSelectedRequest(null);
                }}
                className="px-6 py-2 border border-gray-300 rounded-lg hover:bg-gray-50"
              >
                Fermer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default TeacherAbsenceRequest;
