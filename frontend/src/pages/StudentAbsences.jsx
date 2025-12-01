import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Calendar, CheckCircle, XCircle, AlertTriangle, FileText, Upload, AlertCircle, RefreshCw } from 'lucide-react';
import { attendanceService } from '../services/attendanceService';
import toast from 'react-hot-toast';

const StudentAbsences = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [attendance, setAttendance] = useState([]);
  const [aggregates, setAggregates] = useState({});
  const [eliminationRules, setEliminationRules] = useState(null);
  const [showExcuseModal, setShowExcuseModal] = useState(false);
  const [selectedAttendance, setSelectedAttendance] = useState(null);
  const [excuseData, setExcuseData] = useState({ reason: '', document: null });
  const [documentPreview, setDocumentPreview] = useState(null);

  useEffect(() => {
    if (user?.id) {
      fetchAttendanceData();
      fetchEliminationRules();
    }
  }, [user]);

  const fetchAttendanceData = async () => {
    if (!user?.id) return;
    
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await attendanceService.getStudentAttendance(user.id);
      if (data) {
        setAttendance(data.records || []);
        setAggregates(data.aggregates || {});
        setError(null);
      } else if (err) {
        setError('Erreur lors du chargement des données de présence');
        console.error('Error fetching attendance:', err);
        // Keep existing data if available
      }
    } catch (err) {
      setError('Erreur lors du chargement des données de présence');
      console.error('Error fetching attendance:', err);
      // Keep existing data if available
    } finally {
      setLoading(false);
    }
  };

  const fetchEliminationRules = async () => {
    if (!user?.id) return;
    
    try {
      const { data, error: err } = await attendanceService.getEliminationRules(user.id);
      if (data) {
        setEliminationRules(data);
      } else if (err) {
        console.warn('Error fetching elimination rules:', err);
        // Don't show error for elimination rules - it's not critical
      }
    } catch (err) {
      console.warn('Error fetching elimination rules:', err);
    }
  };

  const handleRequestExcuse = (attendanceRecord) => {
    setSelectedAttendance(attendanceRecord);
    setShowExcuseModal(true);
    setExcuseData({ reason: '', attachmentUrl: '' });
  };

  const handleFileChange = (e) => {
    const file = e.target.files[0];
    if (file) {
      setExcuseData({ ...excuseData, document: file });
      // Create preview URL
      if (file.type.startsWith('image/')) {
        setDocumentPreview(URL.createObjectURL(file));
      } else {
        setDocumentPreview(file.name);
      }
    }
  };

  const handleSubmitExcuse = async () => {
    if (!excuseData.reason.trim()) {
      toast.error('Veuillez fournir une raison');
      return;
    }

    const formData = new FormData();
    formData.append('attendanceId', selectedAttendance.id);
    formData.append('reason', excuseData.reason);
    if (excuseData.document) {
      formData.append('document', excuseData.document);
    }

    const { error } = await attendanceService.submitExcuse(formData);

    if (!error) {
      toast.success('Excuse soumise avec succès');
      setShowExcuseModal(false);
      setExcuseData({ reason: '', document: null });
      setDocumentPreview(null);
      fetchAttendanceData();
    } else {
      toast.error('Erreur lors de la soumission');
    }
  };

  const getStatusBadge = (status) => {
    switch (status) {
      case 'present':
        return { label: 'Présent', color: 'bg-green-100 text-green-700', icon: CheckCircle };
      case 'absent':
        return { label: 'Absent', color: 'bg-red-100 text-red-700', icon: XCircle };
      case 'excused':
        return { label: 'Excusé', color: 'bg-yellow-100 text-yellow-700', icon: AlertTriangle };
      default:
        return { label: status, color: 'bg-gray-100 text-gray-700', icon: Calendar };
    }
  };

  const getExcuseStatusBadge = (status) => {
    switch (status) {
      case 'approved':
        return { label: 'Approuvée', color: 'bg-green-100 text-green-700' };
      case 'rejected':
        return { label: 'Rejetée', color: 'bg-red-100 text-red-700' };
      case 'pending':
        return { label: 'En attente', color: 'bg-yellow-100 text-yellow-700' };
      default:
        return { label: 'Aucune', color: 'bg-gray-100 text-gray-700' };
    }
  };

  const getRiskStatus = () => {
    if (!eliminationRules) return { label: 'Chargement...', color: 'bg-gray-100 text-gray-700', icon: '⏳' };
    
    const hasEliminated = eliminationRules.summary?.eliminated > 0;
    const hasAtRisk = eliminationRules.summary?.atRisk > 0;

    if (hasEliminated) {
      return { label: 'Éliminé', color: 'bg-red-100 text-red-700', icon: '🚫' };
    } else if (hasAtRisk) {
      return { label: 'À Risque', color: 'bg-yellow-100 text-yellow-700', icon: '⚠️' };
    } else {
      return { label: 'OK', color: 'bg-green-100 text-green-700', icon: '✅' };
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  const riskStatus = getRiskStatus();

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Mes Absences</h1>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchAttendanceData}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      <div className="mb-8">
        <p className="text-gray-600">Consultez votre assiduité et justifiez vos absences</p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6 mb-8">
        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <Calendar className="text-[#005B9A]" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{aggregates.total || 0}</h3>
          <p className="text-gray-600">Total séances</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <CheckCircle className="text-green-500" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{aggregates.present || 0}</h3>
          <p className="text-gray-600">Présences</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <XCircle className="text-red-500" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{aggregates.absent || 0}</h3>
          <p className="text-gray-600">Absences</p>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-lg border border-gray-200">
          <div className="flex items-center justify-between mb-2">
            <AlertTriangle className="text-yellow-500" size={32} />
          </div>
          <h3 className="text-3xl font-bold text-gray-800">{aggregates.excused || 0}</h3>
          <p className="text-gray-600">Excusées</p>
        </div>

        <div className={`rounded-xl p-6 shadow-lg ${riskStatus.color}`}>
          <div className="flex items-center justify-between mb-2">
            <span className="text-3xl">{riskStatus.icon}</span>
          </div>
          <h3 className="text-3xl font-bold">{aggregates.attendanceRate || 0}%</h3>
          <p className="font-semibold">{riskStatus.label}</p>
        </div>
      </div>

      {/* Elimination Risk by Course */}
      {eliminationRules && (eliminationRules.summary?.eliminated > 0 || eliminationRules.summary?.atRisk > 0) && (
        <div className="bg-red-50 border-l-4 border-red-500 rounded-xl p-6 mb-8">
          <h3 className="text-lg font-bold text-red-800 mb-4 flex items-center gap-2">
            <AlertTriangle size={24} />
            Avertissement d'élimination
          </h3>
          <div className="space-y-3">
            {eliminationRules.courses
              ?.filter(c => c.status !== 'OK')
              .map((course) => (
                <div key={course.course_id} className="bg-white rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-semibold text-gray-800">{course.course_name}</h4>
                    <span className={`px-3 py-1 rounded-full text-sm font-semibold ${
                      course.status === 'ELIMINATED' ? 'bg-red-100 text-red-700' : 'bg-yellow-100 text-yellow-700'
                    }`}>
                      {course.status === 'ELIMINATED' ? '🚫 Éliminé' : '⚠️ À Risque'}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{course.message}</p>
                  <div className="flex items-center gap-4 text-sm text-gray-700">
                    <span>Absences: {course.absences}/{course.total_sessions}</span>
                    <span>Taux: {course.absenceRate}%</span>
                  </div>
                  <div className="mt-2 bg-gray-200 rounded-full h-2">
                    <div
                      className={`h-2 rounded-full ${
                        course.status === 'ELIMINATED' ? 'bg-red-500' : 'bg-yellow-500'
                      }`}
                      style={{ width: `${course.absenceRate}%` }}
                    />
                  </div>
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Attendance Table */}
      <div className="bg-white rounded-xl shadow-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-gray-200">
          <h2 className="text-xl font-bold text-gray-800">Historique des présences</h2>
        </div>
        
        {attendance.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <Calendar size={64} className="mx-auto mb-4 opacity-50" />
            <p>Aucun enregistrement de présence</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Date</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Cours</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Horaire</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Statut</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Excuse</th>
                  <th className="px-6 py-3 text-left text-xs font-semibold text-gray-600 uppercase tracking-wider">Action</th>
                </tr>
              </thead>
              <tbody className="bg-white divide-y divide-gray-200">
                {attendance.map((record) => {
                  const statusBadge = getStatusBadge(record.status);
                  const excuseBadge = record.excuse_id ? getExcuseStatusBadge(record.excuse_status) : null;
                  const StatusIcon = statusBadge.icon;

                  return (
                    <tr key={record.id} className="hover:bg-gray-50">
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900">
                        {new Date(record.date).toLocaleDateString('fr-FR')}
                      </td>
                      <td className="px-6 py-4 text-sm text-gray-900">
                        <div className="font-semibold">{record.course_name}</div>
                        <div className="text-gray-500">{record.course_code}</div>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-600">
                        {record.start_time && `${record.start_time} - ${record.end_time}`}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className={`inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm font-semibold ${statusBadge.color}`}>
                          <StatusIcon size={16} />
                          {statusBadge.label}
                        </span>
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap">
                        {excuseBadge && (
                          <span className={`inline-flex items-center px-3 py-1 rounded-full text-sm font-semibold ${excuseBadge.color}`}>
                            {excuseBadge.label}
                          </span>
                        )}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-sm">
                        {record.status === 'absent' && !record.excuse_id && (
                          <button
                            onClick={() => handleRequestExcuse(record)}
                            className="inline-flex items-center gap-1 px-3 py-1 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors font-semibold"
                          >
                            <FileText size={16} />
                            Demander excuse
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Excuse Modal */}
      {showExcuseModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-2xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Demander une excuse</h2>
            
            <div className="mb-6 p-4 bg-blue-50 rounded-lg">
              <p className="text-sm text-gray-700">
                <span className="font-semibold">Cours:</span> {selectedAttendance?.course_name}
              </p>
              <p className="text-sm text-gray-700">
                <span className="font-semibold">Date:</span> {new Date(selectedAttendance?.date).toLocaleDateString('fr-FR')}
              </p>
            </div>

            <div className="mb-6">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Raison de l'absence <span className="text-red-500">*</span>
              </label>
              <textarea
                value={excuseData.reason}
                onChange={(e) => setExcuseData({ ...excuseData, reason: e.target.value })}
                rows="5"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                placeholder="Ex: Certificat médical, raison familiale, etc."
              />
            </div>

            <div className="mb-6">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Télécharger un justificatif (optionnel)
              </label>
              <div className="border-2 border-dashed border-gray-300 rounded-lg p-4 hover:border-[#005B9A] transition-colors">
                <input
                  type="file"
                  id="excuse-document"
                  accept=".pdf,.jpg,.jpeg,.png"
                  onChange={handleFileChange}
                  className="hidden"
                />
                <label
                  htmlFor="excuse-document"
                  className="flex flex-col items-center justify-center cursor-pointer"
                >
                  <Upload className="w-8 h-8 text-gray-400 mb-2" />
                  {documentPreview ? (
                    <div className="text-sm text-gray-700">
                      {typeof documentPreview === 'string' && !documentPreview.startsWith('blob:') ? (
                        <span className="font-medium">{documentPreview}</span>
                      ) : (
                        <span className="font-medium">Fichier sélectionné</span>
                      )}
                    </div>
                  ) : (
                    <>
                      <span className="text-sm text-gray-600">Cliquez pour télécharger un fichier</span>
                      <span className="text-xs text-gray-400 mt-1">PDF, JPG, PNG (Max 5MB)</span>
                    </>
                  )}
                </label>
              </div>
              <p className="mt-1 text-xs text-gray-500">
                Certificat médical, attestation ou autre document justificatif
              </p>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setShowExcuseModal(false)}
                className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
              >
                Annuler
              </button>
              <button
                onClick={handleSubmitExcuse}
                className="flex-1 px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors font-semibold"
              >
                Soumettre
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default StudentAbsences;

