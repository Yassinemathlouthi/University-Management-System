import { useState, useEffect } from 'react';
import { FileCheck, Filter, CheckCircle, XCircle, Clock, Eye, AlertCircle, RefreshCw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuth } from '../context/AuthProvider';
import admissionsService from '../services/admissionsService';
import directorsService from '../services/directorsService';

function MasterAdmissions() {
  const { user } = useAuth();
  const [myDepartments, setMyDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [applicationsError, setApplicationsError] = useState(null);
  const [filterStatus, setFilterStatus] = useState('all');
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());
  const [selectedRound, setSelectedRound] = useState(1);
  const [viewingApp, setViewingApp] = useState(null);

  useEffect(() => {
    fetchMyDepartments();
  }, []);

  useEffect(() => {
    if (selectedDept) {
      fetchApplications();
    }
  }, [selectedDept, selectedYear, selectedRound]);

  const fetchMyDepartments = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await directorsService.getMyDepartments();
      if (!err && data) {
        setMyDepartments(data || []);
        if (data.length > 0) {
          setSelectedDept(data[0].department_id);
        }
        setError(null);
      } else if (err) {
        setError('Erreur lors du chargement des départements');
        console.error('Error fetching departments:', err);
      }
    } catch (err) {
      setError('Erreur lors du chargement des départements');
      console.error('Error fetching departments:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchApplications = async () => {
    if (!selectedDept) return;

    setApplicationsError(null);
    try {
      const { data, error: err } = await admissionsService.getDepartmentApplications(
        selectedDept,
        selectedYear,
        selectedRound
      );

      if (!err && data) {
        setApplications(data || []);
        setApplicationsError(null);
      } else if (err) {
        setApplicationsError('Erreur lors du chargement des candidatures');
        console.error('Error fetching applications:', err);
        // Keep existing applications if available
      }
    } catch (err) {
      setApplicationsError('Erreur lors du chargement des candidatures');
      console.error('Error fetching applications:', err);
      // Keep existing applications if available
    }
  };

  const handleReview = async (applicationId, decision, comment) => {
    const { data, error } = await admissionsService.reviewApplication(applicationId, decision, comment);

    if (error) {
      toast.error('Erreur lors de la révision');
    } else {
      toast.success('Décision enregistrée avec succès');
      setViewingApp(null);
      fetchApplications();
    }
  };

  const getStatusBadge = (status) => {
    const styles = {
      submitted: { bg: 'bg-blue-100', text: 'text-blue-800', icon: Clock },
      under_review: { bg: 'bg-yellow-100', text: 'text-yellow-800', icon: Clock },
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
        {labels[status]}
      </span>
    );
  };

  const filteredApplications = applications.filter(app => 
    filterStatus === 'all' || app.status === filterStatus
  );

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
              <FileCheck className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Candidatures Master</h1>
              <p className="text-sm text-gray-500">Réviser et décider des candidatures</p>
            </div>
          </div>
        </div>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="mb-6 bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchMyDepartments}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Applications Error Banner */}
      {applicationsError && (
        <div className="mb-6 bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{applicationsError}</p>
            </div>
            <button
              onClick={fetchApplications}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="bg-white p-4 rounded-lg shadow mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Département</label>
            <select
              value={selectedDept || ''}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              {myDepartments.map((dept) => (
                <option key={dept.department_id} value={dept.department_id}>
                  {dept.department_code} - {dept.department_name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Année</label>
            <input
              type="number"
              value={selectedYear}
              onChange={(e) => setSelectedYear(parseInt(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Round</label>
            <select
              value={selectedRound}
              onChange={(e) => setSelectedRound(parseInt(e.target.value))}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              {[1, 2, 3].map(r => (
                <option key={r} value={r}>Round {r}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Statut</label>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
            >
              <option value="all">Tous</option>
              <option value="submitted">Soumises</option>
              <option value="under_review">En révision</option>
              <option value="accepted">Acceptées</option>
              <option value="waitlisted">En attente</option>
              <option value="denied">Refusées</option>
            </select>
          </div>
        </div>
      </div>

      {/* Applications List */}
      <div className="bg-white rounded-lg shadow">
        {filteredApplications.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <FileCheck className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p>Aucune candidature trouvée</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {filteredApplications.map((app) => (
              <div key={app.id} className="p-6 hover:bg-gray-50">
                <div className="flex items-start justify-between mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">{app.student_name}</h3>
                    <p className="text-sm text-gray-500">{app.student_email}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {getStatusBadge(app.status)}
                    <button
                      onClick={() => setViewingApp(app)}
                      className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                    >
                      <Eye className="h-5 w-5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-gray-500">GPA</p>
                    <p className="font-medium text-lg">{app.gpa}/20</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Année</p>
                    <p className="font-medium">{app.year}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Round</p>
                    <p className="font-medium">{app.round}</p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Soumis le</p>
                    <p className="font-medium">{new Date(app.created_at).toLocaleDateString('fr-FR')}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Review Modal */}
      {viewingApp && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold">Réviser la candidature</h2>
              <p className="text-sm text-gray-500">{viewingApp.student_name}</p>
            </div>

            <div className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-gray-700">GPA</p>
                  <p className="text-lg font-semibold">{viewingApp.gpa}/20</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-gray-700">Statut actuel</p>
                  {getStatusBadge(viewingApp.status)}
                </div>
              </div>

              <div>
                <p className="text-sm font-medium text-gray-700 mb-2">Lettre de motivation</p>
                <div className="p-4 bg-gray-50 rounded-lg max-h-60 overflow-y-auto">
                  <p className="text-sm text-gray-700 whitespace-pre-wrap">{viewingApp.motivation}</p>
                </div>
              </div>

              {viewingApp.dossier_url && (
                <div>
                  <p className="text-sm font-medium text-gray-700 mb-2">Dossier</p>
                  <a
                    href={viewingApp.dossier_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-blue-600 hover:text-blue-700"
                  >
                    <Eye className="h-4 w-4" />
                    Voir le dossier complet
                  </a>
                </div>
              )}

              {viewingApp.status !== 'accepted' && viewingApp.status !== 'denied' && (
                <div className="pt-4 border-t border-gray-200">
                  <p className="text-sm font-medium text-gray-700 mb-3">Décision</p>
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleReview(viewingApp.id, 'accepted', 'Candidature acceptée')}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                    >
                      <CheckCircle className="h-5 w-5" />
                      Accepter
                    </button>
                    <button
                      onClick={() => handleReview(viewingApp.id, 'waitlisted', 'Mis en liste d\'attente')}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition"
                    >
                      <Clock className="h-5 w-5" />
                      Liste d'attente
                    </button>
                    <button
                      onClick={() => handleReview(viewingApp.id, 'denied', 'Candidature refusée')}
                      className="flex-1 flex items-center justify-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
                    >
                      <XCircle className="h-5 w-5" />
                      Refuser
                    </button>
                  </div>
                </div>
              )}
            </div>

            <div className="p-6 border-t border-gray-200">
              <button
                onClick={() => setViewingApp(null)}
                className="w-full px-4 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition"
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

export default MasterAdmissions;

