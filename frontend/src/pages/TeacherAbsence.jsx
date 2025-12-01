import React, { useEffect, useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useAuth } from '../context/AuthProvider';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Calendar, Clock, Send, RefreshCw, AlertCircle, CheckCircle, XCircle, ClipboardList } from 'lucide-react';
import teacherAbsenceService from '../services/teacherAbsenceService';
import { checkServiceHealth, getServiceStatusDisplay } from '../services/healthService';

const statusStyles = {
  pending: {
    container: 'bg-yellow-50 border-yellow-200 text-yellow-800',
    badge: 'bg-yellow-100 text-yellow-700'
  },
  approved: {
    container: 'bg-green-50 border-green-200 text-green-800',
    badge: 'bg-green-100 text-green-700'
  },
  rejected: {
    container: 'bg-red-50 border-red-200 text-red-800',
    badge: 'bg-red-100 text-red-700'
  }
};

const defaultFormValues = {
  absenceDate: '',
  courseId: '',
  reason: '',
  isExcused: false
};

const TeacherAbsence = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const userRoleCodes = useMemo(
    () => (user?.roles ? user.roles.map((role) => role.code || role) : []),
    [user]
  );
  const isTeacher = userRoleCodes.includes('teacher');

  const [absences, setAbsences] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [serviceHealth, setServiceHealth] = useState(null);

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors }
  } = useForm({ defaultValues: defaultFormValues });

  useEffect(() => {
    if (!isTeacher) {
      navigate('/');
    }
  }, [isTeacher, navigate]);

  const fetchServiceHealth = async () => {
    try {
      const health = await checkServiceHealth('attendance');
      setServiceHealth(health);
    } catch (err) {
      setServiceHealth({ healthy: false, status: 'ERROR' });
    }
  };

  const fetchAbsences = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await teacherAbsenceService.getMine();
      setAbsences(response.data || []);
    } catch (err) {
      const message = err.response?.data?.message || err.message || 'Impossible de récupérer vos déclarations.';
      setError(message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!isTeacher) {
      return;
    }
    fetchAbsences();
    fetchServiceHealth();
    const interval = setInterval(fetchServiceHealth, 30000);
    return () => clearInterval(interval);
  }, [isTeacher]);

  const extractErrorMessage = (err, fallback) => err?.response?.data?.message || err?.message || fallback;

  const onSubmit = async (formData) => {
    setIsSubmitting(true);
    try {
      const response = await teacherAbsenceService.submit({
        absenceDate: formData.absenceDate,
        courseId: formData.courseId || null,
        reason: formData.reason,
        isExcused: formData.isExcused || false
      });

      const created = response.data;
      setAbsences((prev) => [created, ...prev]);
      toast.success('Absence déclarée avec succès.');
      reset(defaultFormValues);
    } catch (err) {
      toast.error(extractErrorMessage(err, 'Erreur lors de la déclaration.'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const statusBadge = (status) => {
    const style = statusStyles[status] || statusStyles.pending;
    return (
      <span className={`px-2 py-1 rounded-full text-xs font-semibold ${style.badge}`}> 
        {status === 'pending' && 'En attente'}
        {status === 'approved' && 'Approuvée'}
        {status === 'rejected' && 'Refusée'}
      </span>
    );
  };

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-8">
      {serviceHealth && (
        <div
          className={`p-3 rounded-lg flex items-center justify-between ${
            serviceHealth.healthy ? 'bg-green-50 border border-green-200' : 'bg-red-50 border border-red-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {serviceHealth.healthy ? (
              <CheckCircle className="w-5 h-5 text-green-600" />
            ) : (
              <XCircle className="w-5 h-5 text-red-600" />
            )}
            <span
              className={`text-sm font-medium ${
                serviceHealth.healthy ? 'text-green-800' : 'text-red-800'
              }`}
            >
              Service Absences: {getServiceStatusDisplay(serviceHealth).text}
              {serviceHealth.database && ` (Base de données: ${serviceHealth.database === 'connected' ? 'Connectée' : 'Déconnectée'})`}
            </span>
          </div>
          {!serviceHealth.healthy && (
            <button
              onClick={fetchServiceHealth}
              className="text-sm text-red-600 hover:text-red-800 underline flex items-center gap-1"
            >
              <RefreshCw className="w-4 h-4" />
              Vérifier
            </button>
          )}
        </div>
      )}

      {error && (
        <div className="p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded">
          <div className="flex items-start gap-2">
            <AlertCircle className="w-5 h-5 text-yellow-600" />
            <div className="flex-1">
              <p className="text-yellow-800 font-medium">{error}</p>
            </div>
          </div>
          <button
            onClick={fetchAbsences}
            className="mt-3 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Réessayer
          </button>
        </div>
      )}

      <div className="bg-white rounded-2xl shadow-lg p-8">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-3xl font-bold text-gray-800">Déclarer une absence</h1>
            <p className="text-gray-600">
              Informez l'administration de votre absence pour permettre la mise en place d'un remplacement.
            </p>
          </div>
          <div className="hidden md:flex items-center gap-2 text-sm text-gray-500">
            <Calendar className="w-4 h-4" />
            <span>{new Date().toLocaleDateString('fr-FR')}</span>
          </div>
        </div>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">Date d'absence *</label>
              <input
                type="date"
                {...register('absenceDate', { required: 'La date d\'absence est requise' })}
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
              />
              {errors.absenceDate && (
                <p className="text-red-500 text-sm mt-1">{errors.absenceDate.message}</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">ID du cours (optionnel)</label>
              <input
                type="text"
                {...register('courseId')}
                placeholder="UUID du cours concerné"
                className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Motif *</label>
            <textarea
              {...register('reason', {
                required: 'Le motif est requis',
                minLength: { value: 10, message: 'Le motif doit contenir au moins 10 caractères' }
              })}
              rows={4}
              className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
              placeholder="Décrivez brièvement le motif de votre absence"
            />
            {errors.reason && (
              <p className="text-red-500 text-sm mt-1">{errors.reason.message}</p>
            )}
          </div>

          <div>
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                {...register('isExcused')}
                className="w-4 h-4 text-[#005B9A] border-gray-300 rounded focus:ring-2 focus:ring-[#005B9A]"
              />
              <span className="text-sm font-medium text-gray-700">Cette absence est excusée (justificatif fourni)</span>
            </label>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center gap-2 px-5 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors disabled:opacity-70"
            >
              <Send className="w-4 h-4" />
              {isSubmitting ? 'Envoi en cours...' : 'Soumettre la déclaration'}
            </button>
          </div>
        </form>
      </div>

      <div className="bg-white rounded-2xl shadow-lg p-8">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <ClipboardList className="w-6 h-6 text-[#005B9A]" />
            Historique de mes déclarations
          </h2>
          <button
            onClick={fetchAbsences}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm text-[#005B9A] hover:text-[#004080]"
          >
            <RefreshCw className="w-4 h-4" />
            Actualiser
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-16 text-gray-500">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
          </div>
        ) : absences.length === 0 ? (
          <div className="text-center py-16 text-gray-500">
            <Calendar className="w-12 h-12 mx-auto mb-4 opacity-40" />
            <p>Aucune déclaration pour le moment.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {absences.map((absence) => {
              const style = statusStyles[absence.status] || statusStyles.pending;
              return (
                <div
                  key={absence.id}
                  className={`border rounded-xl p-6 ${style.container}`}
                >
                  <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        <Calendar className="w-4 h-4" />
                        <span>
                          {new Date(absence.absenceDate).toLocaleDateString('fr-FR')}
                        </span>
                        {absence.isExcused && (
                          <span className="ml-2 px-2 py-0.5 bg-blue-100 text-blue-700 rounded text-xs">
                            Justifiée
                          </span>
                        )}
                      </div>
                      <p className="font-semibold text-gray-800">{absence.reason}</p>
                      {absence.courseId && (
                        <p className="text-sm text-gray-600">
                          <span className="font-medium">Cours :</span> {absence.courseId}
                        </p>
                      )}
                      {absence.replacementTeacherId && (
                        <p className="text-sm text-gray-600">
                          <span className="font-medium">Remplaçant assigné :</span> {absence.replacementTeacherId}
                        </p>
                      )}
                    </div>
                    <div className="flex flex-col items-start md:items-end gap-2 text-sm">
                      {statusBadge(absence.status)}
                      <p className="text-gray-500">
                        Soumis le {new Date(absence.createdAt).toLocaleString('fr-FR')}
                      </p>
                      {absence.reviewedAt && (
                        <p className="text-gray-500">
                          Révisé le {new Date(absence.reviewedAt).toLocaleString('fr-FR')}
                        </p>
                      )}
                      {absence.reviewComments && (
                        <p className="text-sm text-gray-600 max-w-sm">
                          <span className="font-medium">Commentaire :</span> {absence.reviewComments}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeacherAbsence;
