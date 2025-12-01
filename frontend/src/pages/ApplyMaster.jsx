import { useState, useEffect } from 'react';
import { GraduationCap, Upload, CheckCircle, XCircle, Clock, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../context/AuthProvider';
import admissionsService from '../services/admissionsService';
import api from '../services/api';

function ApplyMaster() {
  const { user } = useAuth();
  const [departments, setDepartments] = useState([]);
  const [myApplications, setMyApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showForm, setShowForm] = useState(false);
  
  const [formData, setFormData] = useState({
    departmentId: '',
    year: new Date().getFullYear(),
    gpa: '',
    motivation: '',
    dossierUrl: ''
  });

  const [eligibility, setEligibility] = useState(null);
  const [checkingEligibility, setCheckingEligibility] = useState(false);

  useEffect(() => {
    fetchDepartments();
    fetchMyApplications();
  }, []);

  const fetchDepartments = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.get('/api/departements');
      setDepartments(response.data || []);
      setError(null);
    } catch (error) {
      console.error('Error fetching departments:', error);
      setError('Erreur lors du chargement des départements');
      toast.error('Erreur lors du chargement des départements');
      // Keep existing departments if available
    } finally {
      setLoading(false);
    }
  };

  const fetchMyApplications = async () => {
    try {
      const { data, error: err } = await admissionsService.getMyApplications();
      if (!err && data) {
        setMyApplications(data);
      } else if (err) {
        console.warn('Error fetching applications:', err);
        // Don't show error for applications - it's not critical for initial load
      }
    } catch (err) {
      console.warn('Error fetching applications:', err);
    }
  };

  const checkEligibility = async (deptId) => {
    if (!deptId) return;
    
    setCheckingEligibility(true);
    const { data, error } = await admissionsService.checkEligibility(deptId);
    setCheckingEligibility(false);
    
    if (error) {
      toast.error('Erreur lors de la vérification d\'éligibilité');
      setEligibility(null);
    } else {
      setEligibility(data);
    }
  };

  const handleDepartmentChange = (deptId) => {
    setFormData({ ...formData, departmentId: deptId });
    checkEligibility(deptId);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!formData.departmentId || !formData.gpa || !formData.motivation) {
      toast.error('Veuillez remplir tous les champs requis');
      return;
    }

    if (parseFloat(formData.gpa) < 0 || parseFloat(formData.gpa) > 20) {
      toast.error('Le GPA doit être entre 0 et 20');
      return;
    }

    const { data, error } = await admissionsService.submitApplication(
      formData.departmentId,
      formData.year,
      parseFloat(formData.gpa),
      formData.motivation,
      formData.dossierUrl
    );

    if (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de la soumission');
    } else {
      toast.success('Candidature soumise avec succès!');
      setShowForm(false);
      setFormData({
        departmentId: '',
        year: new Date().getFullYear(),
        gpa: '',
        motivation: '',
        dossierUrl: ''
      });
      setEligibility(null);
      fetchMyApplications();
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      submitted: { bg: 'bg-blue-100', text: 'text-blue-800', icon: Clock },
      under_review: { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: AlertCircle },
      accepted: { bg: 'bg-green-100', text: 'text-green-800', icon: CheckCircle },
      waitlisted: { bg: 'bg-orange-100', text: 'text-orange-800', icon: Clock },
      denied: { bg: 'bg-red-100', text: 'text-red-800', icon: XCircle }
    };

    const style = styles[status] || styles.submitted;
    const Icon = style.icon;

    const labels = {
      submitted: 'Soumise',
      under_review: 'En révision',
      accepted: 'Acceptée',
      waitlisted: 'En attente',
      denied: 'Refusée'
    };

    return (
      <span className={`inline-flex items-center gap-1 px-2 py-1 rounded text-xs font-medium ${style.bg} ${style.text}`}>
        <Icon className="h-3 w-3" />
        {labels[status] || status}
      </span>
    );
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
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <GraduationCap className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Candidature Master</h1>
              <p className="text-sm text-gray-500">Postulez pour un programme de master</p>
            </div>
          </div>
          {!showForm && (
            <button
              onClick={() => setShowForm(true)}
              className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              Nouvelle candidature
            </button>
          )}
        </div>
      </div>

      {/* Application Form */}
      {showForm && (
        <div className="bg-white p-6 rounded-lg shadow mb-6">
          <h2 className="text-lg font-semibold mb-4">Nouvelle Candidature</h2>
          
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Département <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.departmentId}
                  onChange={(e) => handleDepartmentChange(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                >
                  <option value="">Sélectionner un département</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.code} - {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Année <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  value={formData.year}
                  onChange={(e) => setFormData({ ...formData, year: parseInt(e.target.value) })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  GPA (Moyenne) <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="20"
                  value={formData.gpa}
                  onChange={(e) => setFormData({ ...formData, gpa: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Ex: 14.50"
                  required
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Lien du dossier (optionnel)
                </label>
                <input
                  type="url"
                  value={formData.dossierUrl}
                  onChange={(e) => setFormData({ ...formData, dossierUrl: e.target.value })}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="https://drive.google.com/..."
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Lettre de motivation <span className="text-red-500">*</span>
              </label>
              <textarea
                value={formData.motivation}
                onChange={(e) => setFormData({ ...formData, motivation: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                rows="6"
                placeholder="Expliquez votre motivation pour ce programme de master..."
                required
              />
            </div>

            {/* Eligibility Check */}
            {checkingEligibility && (
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm text-blue-700">Vérification d'éligibilité en cours...</p>
              </div>
            )}

            {eligibility && (
              <div className={`p-4 border rounded-lg ${
                eligibility.eligible ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'
              }`}>
                <p className={`text-sm font-medium ${
                  eligibility.eligible ? 'text-green-700' : 'text-red-700'
                }`}>
                  {eligibility.eligible ? '✓ Vous êtes éligible' : '✗ Non éligible'}
                </p>
                {eligibility.message && (
                  <p className={`text-sm mt-1 ${
                    eligibility.eligible ? 'text-green-600' : 'text-red-600'
                  }`}>
                    {eligibility.message}
                  </p>
                )}
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setFormData({
                    departmentId: '',
                    year: new Date().getFullYear(),
                    gpa: '',
                    motivation: '',
                    dossierUrl: ''
                  });
                  setEligibility(null);
                }}
                className="flex-1 px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
              >
                Annuler
              </button>
              <button
                type="submit"
                disabled={eligibility && !eligibility.eligible}
                className={`flex-1 px-4 py-2 rounded-lg transition ${
                  eligibility && !eligibility.eligible
                    ? 'bg-gray-300 text-gray-500 cursor-not-allowed'
                    : 'bg-blue-600 text-white hover:bg-blue-700'
                }`}
              >
                Soumettre la candidature
              </button>
            </div>
          </form>
        </div>
      )}

      {/* My Applications */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Mes Candidatures</h2>
        </div>
        
        {myApplications.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <GraduationCap className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p>Aucune candidature soumise</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {myApplications.map((app) => (
              <div key={app.id} className="p-6 hover:bg-gray-50 transition">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">{app.department_name}</h3>
                    <p className="text-sm text-gray-500">Année: {app.year} • Round: {app.round}</p>
                  </div>
                  {getStatusBadge(app.status)}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-3">
                  <div>
                    <p className="text-xs text-gray-500">GPA</p>
                    <p className="font-medium">{app.gpa}/20</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Date de soumission</p>
                    <p className="font-medium">{new Date(app.created_at).toLocaleDateString('fr-FR')}</p>
                  </div>
                  {app.decided_at && (
                    <div>
                      <p className="text-xs text-gray-500">Date de décision</p>
                      <p className="font-medium">{new Date(app.decided_at).toLocaleDateString('fr-FR')}</p>
                    </div>
                  )}
                </div>

                {app.decision_comment && (
                  <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                    <p className="text-xs text-gray-500 mb-1">Commentaire</p>
                    <p className="text-sm text-gray-700">{app.decision_comment}</p>
                  </div>
                )}

                {app.dossier_url && (
                  <a
                    href={app.dossier_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700 mt-2"
                  >
                    <Upload className="h-4 w-4" />
                    Voir le dossier
                  </a>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ApplyMaster;

