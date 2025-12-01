import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { useNavigate } from 'react-router-dom';
import { 
  GraduationCap, 
  CheckCircle, 
  XCircle, 
  Clock, 
  AlertCircle,
  FileText,
  TrendingUp,
  Award,
  Send,
  Edit,
  Trash2,
  RefreshCw
} from 'lucide-react';
import specialtyRequestService from '../services/specialtyRequestService';

const SpecialtyRequest = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  
  // State management
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  
  // Eligibility data
  const [eligibility, setEligibility] = useState(null);
  const [myRequests, setMyRequests] = useState([]);
  const [gpaData, setGpaData] = useState(null);
  const [keySubjects, setKeySubjects] = useState(null);
  
  // Form state
  const [preferredProgramId, setPreferredProgramId] = useState('');
  const [alternateProgramId, setAlternateProgramId] = useState('');
  const [studentComments, setStudentComments] = useState('');
  const [editingRequestId, setEditingRequestId] = useState(null);

  useEffect(() => {
    if (user?.id) {
      loadData();
    }
  }, [user]);

  const loadData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Load eligibility and existing requests in parallel
      const [eligibilityData, requestsData] = await Promise.all([
        specialtyRequestService.checkEligibility().catch(err => {
          console.warn('Eligibility check failed:', err);
          return null;
        }),
        specialtyRequestService.getMyRequests().catch(err => {
          console.warn('Failed to load requests:', err);
          return [];
        })
      ]);

      setEligibility(eligibilityData);
      setMyRequests(requestsData);

      // If eligible, load GPA data
      if (eligibilityData?.eligible && eligibilityData.student_id) {
        const gpa = await specialtyRequestService.getStudentGPA(
          eligibilityData.student_id,
          { levelId: eligibilityData.current_level_id, academicYear: eligibilityData.academic_year }
        ).catch(err => {
          console.warn('Failed to load GPA:', err);
          return null;
        });
        setGpaData(gpa);
      }
    } catch (err) {
      console.error('Error loading data:', err);
      setError('Erreur lors du chargement des données.');
    } finally {
      setLoading(false);
    }
  };

  const handleProgramChange = async (programId, type) => {
    if (type === 'preferred') {
      setPreferredProgramId(programId);
    } else {
      setAlternateProgramId(programId);
    }

    // Load key subjects for selected program
    if (programId && eligibility?.student_id) {
      try {
        const subjects = await specialtyRequestService.getKeySubjectsGrades(
          eligibility.student_id,
          programId
        );
        setKeySubjects(subjects);
      } catch (err) {
        console.warn('Failed to load key subjects:', err);
      }
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!preferredProgramId) {
      setError('Veuillez sélectionner une spécialité préférée.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const requestData = {
        academicYear: eligibility.academic_year,
        preferredProgramId,
        alternateProgramId: alternateProgramId || null,
        studentComments: studentComments || null
      };

      if (editingRequestId) {
        await specialtyRequestService.updateRequest(editingRequestId, requestData);
        setSuccess('Demande mise à jour avec succès!');
      } else {
        await specialtyRequestService.submitRequest(requestData);
        setSuccess('Demande soumise avec succès!');
      }

      // Reload data
      await loadData();
      
      // Reset form
      setPreferredProgramId('');
      setAlternateProgramId('');
      setStudentComments('');
      setEditingRequestId(null);
      setKeySubjects(null);
    } catch (err) {
      console.error('Submit error:', err);
      setError(err.response?.data?.message || 'Erreur lors de la soumission de la demande.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEdit = (request) => {
    setEditingRequestId(request.id);
    setPreferredProgramId(request.preferred_program_id);
    setAlternateProgramId(request.alternate_program_id || '');
    setStudentComments(request.student_comments || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCancelEdit = () => {
    setEditingRequestId(null);
    setPreferredProgramId('');
    setAlternateProgramId('');
    setStudentComments('');
    setKeySubjects(null);
  };

  const handleCancelRequest = async (requestId) => {
    if (!confirm('Êtes-vous sûr de vouloir annuler cette demande?')) {
      return;
    }

    try {
      await specialtyRequestService.cancelRequest(requestId);
      setSuccess('Demande annulée avec succès.');
      await loadData();
    } catch (err) {
      console.error('Cancel error:', err);
      setError(err.response?.data?.message || 'Erreur lors de l\'annulation de la demande.');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <RefreshCw className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Chargement...</p>
        </div>
      </div>
    );
  }

  // Not eligible or no eligibility data
  if (!eligibility?.eligible) {
    return (
      <div className="max-w-4xl mx-auto p-6">
        <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-6">
          <div className="flex items-start">
            <AlertCircle className="w-6 h-6 text-yellow-600 mr-3 flex-shrink-0 mt-1" />
            <div>
              <h3 className="font-semibold text-yellow-900 mb-2">
                Non éligible pour une demande de spécialité
              </h3>
              <p className="text-yellow-800">
                {eligibility?.reason || 'Vous n\'êtes pas actuellement éligible pour soumettre une demande de spécialité.'}
              </p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">
          Demande de Spécialité
        </h1>
        <p className="text-gray-600">
          Sélectionnez votre spécialité préférée pour la deuxième année
        </p>
      </div>

      {/* GPA Warning - Show if student hasn't passed first year */}
      {eligibility?.can_submit === false && (
        <div className="mb-6 bg-yellow-50 border-l-4 border-yellow-400 p-6 rounded-lg">
          <div className="flex items-start">
            <AlertCircle className="w-6 h-6 text-yellow-600 mr-3 flex-shrink-0 mt-1" />
            <div className="flex-1">
              <h3 className="font-semibold text-yellow-900 mb-2">
                Validation de première année requise
              </h3>
              <p className="text-yellow-800 mb-3">
                Vous devez avoir une moyenne générale ≥ 10/20 pour soumettre une demande de spécialité.
              </p>
              <div className="bg-white rounded-lg p-4 border border-yellow-200">
                <div className="flex justify-between items-center mb-2">
                  <span className="text-sm font-medium text-gray-700">Votre moyenne actuelle:</span>
                  <span className={`text-2xl font-bold ${eligibility.current_gpa >= 10 ? 'text-green-600' : 'text-red-600'}`}>
                    {eligibility.current_gpa?.toFixed(2) || '0.00'} / 20
                  </span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-sm font-medium text-gray-700">Moyenne requise:</span>
                  <span className="text-lg font-semibold text-green-600">
                    {eligibility.gpa_requirement?.toFixed(2) || '10.00'} / 20
                  </span>
                </div>
              </div>
              <p className="text-sm text-yellow-700 mt-3">
                ℹ️ Vous pouvez consulter les spécialités disponibles ci-dessous, mais vous ne pourrez soumettre votre demande qu'après avoir validé votre première année.
              </p>
            </div>
          </div>
        </div>
      )}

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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - GPA and Info */}
        <div className="lg:col-span-1 space-y-6">
          {/* GPA Card */}
          {gpaData && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-4">
                <TrendingUp className="w-5 h-5 text-blue-600 mr-2" />
                <h3 className="font-semibold text-gray-900">Votre Moyenne</h3>
              </div>
              <div className="text-center">
                <div className={`text-4xl font-bold ${gpaData.gpa >= 10 ? 'text-green-600' : 'text-red-600'}`}>
                  {gpaData.gpa.toFixed(2)}
                </div>
                <p className="text-gray-600 text-sm mt-2">/ 20</p>
                <div className="mt-4 pt-4 border-t">
                  <div className="text-sm text-gray-600 space-y-1">
                    <div className="flex justify-between">
                      <span>Cours:</span>
                      <span className="font-medium">{gpaData.total_courses}</span>
                    </div>
                    <div className="flex justify-between">
                      <span>Notes:</span>
                      <span className="font-medium">{gpaData.total_grades}</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Key Subjects */}
          {keySubjects && keySubjects.key_subjects && keySubjects.key_subjects.length > 0 && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-4">
                <Award className="w-5 h-5 text-purple-600 mr-2" />
                <h3 className="font-semibold text-gray-900">Matières Clés</h3>
              </div>
              <div className="space-y-3">
                {keySubjects.key_subjects.map((subject, idx) => (
                  <div key={idx} className="border-b pb-2 last:border-0">
                    <div className="flex justify-between items-start mb-1">
                      <span className="text-sm font-medium text-gray-700">
                        {subject.subject_code}
                      </span>
                      {subject.requirement_met ? (
                        <CheckCircle className="w-4 h-4 text-green-600" />
                      ) : (
                        <XCircle className="w-4 h-4 text-red-600" />
                      )}
                    </div>
                    <div className="flex justify-between text-xs text-gray-600">
                      <span>Votre note: {subject.student_grade !== null ? subject.student_grade.toFixed(2) : 'N/A'}</span>
                      <span>Requis: {subject.minimum_required}</span>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Validées:</span>
                  <span className="font-semibold">
                    {keySubjects.subjects_passed} / {keySubjects.total_key_subjects}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right Column - Form and Requests */}
        <div className="lg:col-span-2 space-y-6">
          {/* Submission Form */}
          {(!myRequests.some(r => r.status === 'pending') || editingRequestId) && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center">
                  <FileText className="w-5 h-5 text-blue-600 mr-2" />
                  <h3 className="font-semibold text-gray-900">
                    {editingRequestId ? 'Modifier la Demande' : 'Nouvelle Demande'}
                  </h3>
                </div>
                {editingRequestId && (
                  <button
                    onClick={handleCancelEdit}
                    className="text-sm text-gray-600 hover:text-gray-800"
                  >
                    Annuler
                  </button>
                )}
              </div>

              <form onSubmit={handleSubmit} className="space-y-6">
                {/* Preferred Program */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Spécialité Préférée <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={preferredProgramId}
                    onChange={(e) => handleProgramChange(e.target.value, 'preferred')}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">-- Sélectionnez --</option>
                    {eligibility.available_programs?.map(program => (
                      <option key={program.id} value={program.id}>
                        {program.code} - {program.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Alternate Program */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Spécialité Alternative (Recommandé) <span className="text-yellow-600">⚠️</span>
                  </label>
                  <select
                    value={alternateProgramId}
                    onChange={(e) => handleProgramChange(e.target.value, 'alternate')}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">-- Aucune --</option>
                    {eligibility.available_programs
                      ?.filter(p => p.id !== preferredProgramId)
                      .map(program => (
                        <option key={program.id} value={program.id}>
                          {program.code} - {program.name}
                        </option>
                      ))}
                  </select>
                  <div className="mt-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                    <p className="text-sm text-blue-900 font-medium mb-1">
                      ⚡ Assignation Automatique
                    </p>
                    <p className="text-xs text-blue-800">
                      <strong>Important:</strong> Si votre 1ère choix est refusé, vous serez <strong>automatiquement assigné</strong> à cette spécialité alternative sans intervention manuelle. Choisissez avec soin!
                    </p>
                  </div>
                  <p className="mt-2 text-xs text-gray-600">
                    <strong>Spécialités disponibles par département:</strong><br/>
                    • INFORMATIQUE: DSI (Développement de Systèmes d'Information) ou RSI (Réseaux et Systèmes Informatiques)<br/>
                    • ÉLECTRIQUE: EI (Électricité Industrielle) ou AII (Automatisme et Informatique Industrielle)<br/>
                    • MÉCANIQUE: MI (Maintenance Industrielle) ou Mécatronique<br/>
                    • GÉNIE CIVIL: BAT (Bâtiment) ou TP (Travaux Publics et Communaux)
                  </p>
                </div>

                {/* Comments */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Commentaires (Optionnel)
                  </label>
                  <textarea
                    value={studentComments}
                    onChange={(e) => setStudentComments(e.target.value)}
                    rows={4}
                    placeholder="Expliquez pourquoi vous souhaitez cette spécialité..."
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                  />
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={submitting || eligibility?.can_submit === false}
                  className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
                >
                  {submitting ? (
                    <>
                      <RefreshCw className="w-5 h-5 mr-2 animate-spin" />
                      Envoi en cours...
                    </>
                  ) : eligibility?.can_submit === false ? (
                    <>
                      <XCircle className="w-5 h-5 mr-2" />
                      Moyenne insuffisante (Validation 1ère année requise)
                    </>
                  ) : (
                    <>
                      <Send className="w-5 h-5 mr-2" />
                      {editingRequestId ? 'Mettre à jour' : 'Soumettre la demande'}
                    </>
                  )}
                </button>
                
                {/* Additional info if not eligible to submit */}
                {eligibility?.can_submit === false && (
                  <div className="mt-3 p-3 bg-gray-50 border border-gray-200 rounded-lg">
                    <p className="text-sm text-gray-700 text-center">
                      ⚠️ La soumission sera possible après validation de votre première année (moyenne ≥ 10/20)
                    </p>
                  </div>
                )}
              </form>
            </div>
          )}

          {/* My Requests */}
          {myRequests.length > 0 && (
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center mb-6">
                <GraduationCap className="w-5 h-5 text-blue-600 mr-2" />
                <h3 className="font-semibold text-gray-900">Mes Demandes</h3>
              </div>

              <div className="space-y-4">
                {myRequests.map(request => (
                  <div key={request.id} className="border rounded-lg p-4">
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-2">
                          <span className={`px-3 py-1 rounded-full text-xs font-medium ${
                            request.status === 'approved' ? 'bg-green-100 text-green-800' :
                            request.status === 'rejected' ? 'bg-red-100 text-red-800' :
                            request.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                            request.status === 'under_review' ? 'bg-blue-100 text-blue-800' :
                            'bg-gray-100 text-gray-800'
                          }`}>
                            {specialtyRequestService.getStatusLabel(request.status)}
                          </span>
                          <span className="text-xs text-gray-500">
                            {new Date(request.submission_date).toLocaleDateString('fr-FR')}
                          </span>
                        </div>
                        <div className="text-sm space-y-1">
                          <div>
                            <span className="text-gray-600">Préférée:</span>{' '}
                            <span className="font-medium">{request.preferred_program_name}</span>
                          </div>
                          {request.alternate_program_name && (
                            <div>
                              <span className="text-gray-600">Alternative:</span>{' '}
                              <span className="font-medium">{request.alternate_program_name}</span>
                            </div>
                          )}
                          {request.assigned_program_name && (
                            <div className="text-green-700 font-medium">
                              ✓ Assigné: {request.assigned_program_name}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Actions */}
                      {specialtyRequestService.canEditRequest(request) && !editingRequestId && (
                        <div className="flex gap-2 ml-4">
                          <button
                            onClick={() => handleEdit(request)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded"
                            title="Modifier"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleCancelRequest(request.id)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded"
                            title="Annuler"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      )}
                    </div>

                    {request.student_comments && (
                      <div className="mt-3 pt-3 border-t text-sm">
                        <p className="text-gray-600 italic">"{request.student_comments}"</p>
                      </div>
                    )}

                    {request.evaluations && request.evaluations.length > 0 && (
                      <div className="mt-3 pt-3 border-t">
                        <p className="text-xs font-medium text-gray-700 mb-2">Évaluations:</p>
                        {request.evaluations.map((evaluation, idx) => (
                          <div key={idx} className="text-xs text-gray-600 bg-gray-50 rounded p-2 mb-2">
                            <div className="flex justify-between mb-1">
                              <span className="font-medium">{evaluation.evaluator_name}</span>
                              <span>{new Date(evaluation.evaluated_at).toLocaleDateString('fr-FR')}</span>
                            </div>
                            {evaluation.comments && <p className="italic">"{evaluation.comments}"</p>}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default SpecialtyRequest;
