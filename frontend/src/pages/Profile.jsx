import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthProvider';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import profileService from '../services/profileService';
import ErrorBoundary from '../components/ErrorBoundary';
import { checkServiceHealth, getServiceStatusDisplay } from '../services/healthService';
import { 
  User, 
  Mail, 
  Calendar, 
  Shield, 
  Edit3, 
  Save, 
  X, 
  Camera,
  CheckCircle,
  AlertCircle,
  Lock,
  Eye,
  EyeOff,
  RefreshCw,
  XCircle
} from 'lucide-react';

const Profile = () => {
  const { user, updateUser } = useAuth();
  const userRoleCodes = user?.roles ? user.roles.map((role) => role.code || role) : [];
  const isTeacher = userRoleCodes.includes('teacher');
  const [isEditing, setIsEditing] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [profileData, setProfileData] = useState(null);
  const [error, setError] = useState(null);
  const [serviceHealth, setServiceHealth] = useState(null);
  const abortControllerRef = useRef(null);
  const toastIdRef = useRef(null);
  
  const { register, handleSubmit, formState: { errors }, reset, watch } = useForm({
    defaultValues: {
      teacherProfile: {
        phone: '',
        officeLocation: '',
        officeHours: '',
        bio: '',
        expertise: ''
      }
    }
  });
  const password = watch('newPassword');

  useEffect(() => {
    fetchProfile();
    
    // Auto-refresh every 30 seconds
    const refreshInterval = setInterval(() => {
      fetchProfile();
    }, 30000);
    
    // Cleanup: cancel requests on unmount
    return () => {
      clearInterval(refreshInterval);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  const fetchProfile = async () => {
    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    
    abortControllerRef.current = new AbortController();
    setError(null);
    
    try {
      const response = await profileService.getMe();
      const data = response.data;
      setProfileData(data);
      reset({
        ...data,
        teacherProfile: {
          phone: data.teacherProfile?.phone || '',
          officeLocation: data.teacherProfile?.officeLocation || '',
          officeHours: data.teacherProfile?.officeHours || '',
          bio: data.teacherProfile?.bio || '',
          expertise: data.teacherProfile?.expertise || ''
        }
      });
      setError(null);
    } catch (error) {
      // Don't update state if request was aborted
      if (error.name === 'AbortError' || error.name === 'CanceledError') {
        return;
      }
      
      console.error('Error fetching profile:', error);
      
      // Only show toast if not already shown and not a service error
      if (!toastIdRef.current && error.errorType !== 'service') {
        toastIdRef.current = toast.error('Erreur lors du chargement du profil', {
          id: 'profile-error'
        });
        setTimeout(() => { toastIdRef.current = null; }, 5000);
      }
      
      // Determine error type and message
      let errorMessage = 'Erreur lors du chargement du profil';
      if (error.response?.data?.errorType === 'connection' || error.code === 'ECONNREFUSED') {
        errorMessage = 'Le service Profil n\'est pas démarré. Veuillez démarrer le service sur le port 5006.';
      } else if (error.response?.data?.errorType === 'database' || error.response?.data?.message?.includes('Database')) {
        errorMessage = 'Erreur de connexion à la base de données. Vérifiez la configuration de la base de données.';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      setError(errorMessage);
    } finally {
      abortControllerRef.current = null;
    }
  };

  // Check service health on mount
  const checkHealth = async () => {
    try {
      const health = await checkServiceHealth('profil');
      setServiceHealth(health);
    } catch (err) {
      setServiceHealth({ healthy: false, status: 'ERROR' });
    }
  };

  useEffect(() => {
    checkHealth();
    const healthInterval = setInterval(checkHealth, 30000);
    return () => clearInterval(healthInterval);
  }, []);

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const payload = {
        firstName: data.firstName,
        lastName: data.lastName,
        avatarUrl: profileData?.avatarUrl || null,
        teacherProfile: {
          phone: data.teacherProfile?.phone || '',
          officeLocation: data.teacherProfile?.officeLocation || '',
          officeHours: data.teacherProfile?.officeHours || '',
          bio: data.teacherProfile?.bio || '',
          expertise: data.teacherProfile?.expertise || ''
        }
      };

      if (data.newPassword && data.newPassword.trim()) {
        payload.newPassword = data.newPassword;
      }

      const response = await profileService.updateMe(payload);
      const updatedProfile = response.data;

      updateUser(updatedProfile);
      setProfileData(updatedProfile);
      reset({
        ...updatedProfile,
        teacherProfile: {
          phone: updatedProfile.teacherProfile?.phone || '',
          officeLocation: updatedProfile.teacherProfile?.officeLocation || '',
          officeHours: updatedProfile.teacherProfile?.officeHours || '',
          bio: updatedProfile.teacherProfile?.bio || '',
          expertise: updatedProfile.teacherProfile?.expertise || ''
        }
      });

      toast.success('Profil mis à jour avec succès !');
      setIsEditing(false);
    } catch (error) {
      console.error('Error updating profile:', error);
      toast.error(error.response?.data?.message || 'Erreur lors de la mise à jour');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCancel = () => {
    reset({
      ...profileData,
      teacherProfile: {
        phone: profileData?.teacherProfile?.phone || '',
        officeLocation: profileData?.teacherProfile?.officeLocation || '',
        officeHours: profileData?.teacherProfile?.officeHours || '',
        bio: profileData?.teacherProfile?.bio || '',
        expertise: profileData?.teacherProfile?.expertise || ''
      }
    });
    setIsEditing(false);
  };

  if (!profileData && !error) {
    return (
      <ErrorBoundary message="Une erreur est survenue lors du chargement du profil.">
        <div className="flex items-center justify-center min-h-screen">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-[#005B9A]"></div>
        </div>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary message="Une erreur est survenue lors du chargement du profil.">
      <div className="max-w-4xl mx-auto p-6 space-y-8">
        {/* Service Health Indicator */}
        {serviceHealth && (
          <div className={`mb-4 p-3 rounded-lg flex items-center justify-between ${
            serviceHealth.healthy 
              ? 'bg-green-50 border border-green-200' 
              : 'bg-red-50 border border-red-200'
          }`}>
            <div className="flex items-center gap-2">
              {serviceHealth.healthy ? (
                <CheckCircle className="w-5 h-5 text-green-600" />
              ) : (
                <XCircle className="w-5 h-5 text-red-600" />
              )}
              <span className={`text-sm font-medium ${
                serviceHealth.healthy ? 'text-green-800' : 'text-red-800'
              }`}>
                Service Profil: {getServiceStatusDisplay(serviceHealth).text}
                {serviceHealth.database && ` (Base de données: ${serviceHealth.database === 'connected' ? 'Connectée' : 'Déconnectée'})`}
              </span>
            </div>
            {!serviceHealth.healthy && (
              <button
                onClick={checkHealth}
                className="text-sm text-red-600 hover:text-red-800 underline flex items-center gap-1"
              >
                <RefreshCw className="w-4 h-4" />
                Vérifier
              </button>
            )}
          </div>
        )}

        {/* Error Banner */}
        {error && (
          <div className="p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded">
            <div className="flex items-start">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2 mt-0.5" />
              <div className="flex-1">
                <p className="text-yellow-800 font-medium">{error}</p>
                {error.includes('n\'est pas démarré') && (
                  <div className="mt-2 text-sm text-yellow-700">
                    <p className="font-medium">Solution:</p>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      <li>Exécutez le script <code className="bg-yellow-100 px-1 rounded">start-all-services.ps1</code> dans le dossier microservices</li>
                      <li>Ou démarrez manuellement le service: <code className="bg-yellow-100 px-1 rounded">cd microservices/service-profil && npm start</code></li>
                    </ul>
                  </div>
                )}
                {error.includes('base de données') && (
                  <div className="mt-2 text-sm text-yellow-700">
                    <p className="font-medium">Solution:</p>
                    <ul className="list-disc list-inside mt-1 space-y-1">
                      <li>Vérifiez que MySQL est démarré</li>
                      <li>Vérifiez les variables d'environnement (DB_HOST, DB_PORT, DB_USER, DB_PASSWORD, DB_NAME) dans le fichier .env du service</li>
                    </ul>
                  </div>
                )}
              </div>
            </div>
            <button
              onClick={fetchProfile}
              className="mt-3 px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        )}
        
        {/* Header */}
        <div className="bg-white rounded-2xl shadow-lg p-8">
        <div className="flex items-center justify-between mb-6">
            <div className="flex items-center gap-4">
            <div className="w-20 h-20 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-full flex items-center justify-center">
              {profileData?.avatarUrl ? (
                <img 
                  src={profileData?.avatarUrl} 
                  alt="Avatar" 
                  className="w-20 h-20 rounded-full object-cover"
                />
              ) : (
                <User className="w-10 h-10 text-white" />
              )}
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-800">
                {profileData?.firstName || ''} {profileData?.lastName || ''}
              </h1>
              <p className="text-gray-600 text-lg">{profileData?.email || ''}</p>
              <div className="flex items-center gap-2 mt-2">
                <Shield className="w-4 h-4 text-[#005B9A]" />
                <span className="text-sm font-medium text-[#005B9A]">
                  {profileData?.roleNames?.join(', ') || 'Utilisateur'}
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={() => setIsEditing(!isEditing)}
            className="flex items-center gap-2 px-4 py-2 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors"
          >
            <Edit3 className="w-4 h-4" />
            {isEditing ? 'Annuler' : 'Modifier'}
          </button>
        </div>
      </div>

      {/* Profile Form */}
      <div className="bg-white rounded-2xl shadow-lg p-8">
        <h2 className="text-2xl font-bold text-gray-800 mb-6">Informations du profil</h2>
        
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* First Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Prénom
              </label>
              {isEditing ? (
                <input
                  {...register('firstName', { required: 'Le prénom est requis' })}
                  type="text"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                  placeholder="Votre prénom"
                />
              ) : (
                <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                  {profileData?.firstName || ''}
                </div>
              )}
              {errors.firstName && (
                <p className="text-red-500 text-sm mt-1">{errors.firstName.message}</p>
              )}
            </div>

            {/* Last Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Nom
              </label>
              {isEditing ? (
                <input
                  {...register('lastName', { required: 'Le nom est requis' })}
                  type="text"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                  placeholder="Votre nom"
                />
              ) : (
                <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                  {profileData?.lastName || ''}
                </div>
              )}
              {errors.lastName && (
                <p className="text-red-500 text-sm mt-1">{errors.lastName.message}</p>
              )}
            </div>

            {/* Email */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email
              </label>
              {isEditing ? (
                <input
                  {...register('email', { 
                    required: 'L\'email est requis',
                    pattern: {
                      value: /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i,
                      message: 'Email invalide'
                    }
                  })}
                  type="email"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                  placeholder="votre@email.com"
                />
              ) : (
                <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg flex items-center gap-2">
                  <Mail className="w-4 h-4 text-gray-500" />
                  {profileData?.email || ''}
                </div>
              )}
              {errors.email && (
                <p className="text-red-500 text-sm mt-1">{errors.email.message}</p>
              )}
            </div>

            {/* Password */}
            {isEditing && (
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Nouveau mot de passe (optionnel)
                </label>
                <div className="relative">
                  <input
                    {...register('newPassword', {
                      minLength: {
                        value: 8,
                        message: 'Le mot de passe doit contenir au moins 8 caractères'
                      }
                    })}
                    type={showPassword ? 'text' : 'password'}
                    className="w-full px-4 py-3 pr-12 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                    placeholder="Laissez vide pour ne pas changer"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-500 hover:text-gray-700"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
                {errors.newPassword && (
                  <p className="text-red-500 text-sm mt-1">{errors.newPassword.message}</p>
                )}
              </div>
            )}
          </div>

          {isTeacher && (
            <div className="border-t pt-6">
              <h3 className="text-lg font-semibold text-gray-800 mb-4">Informations pédagogiques</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Phone */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Téléphone professionnel
                  </label>
                  {isEditing ? (
                    <input
                      {...register('teacherProfile.phone', {
                        maxLength: { value: 30, message: '30 caractères maximum' }
                      })}
                      type="text"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Ex: +216 70 000 000"
                    />
                  ) : (
                    <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                      {profileData?.teacherProfile?.phone || 'Non renseigné'}
                    </div>
                  )}
                  {errors.teacherProfile?.phone && (
                    <p className="text-red-500 text-sm mt-1">{errors.teacherProfile.phone.message}</p>
                  )}
                </div>

                {/* Office Location */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Bureau
                  </label>
                  {isEditing ? (
                    <input
                      {...register('teacherProfile.officeLocation', {
                        maxLength: { value: 120, message: '120 caractères maximum' }
                      })}
                      type="text"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Ex: Bloc B - Salle 203"
                    />
                  ) : (
                    <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                      {profileData?.teacherProfile?.officeLocation || 'Non renseigné'}
                    </div>
                  )}
                  {errors.teacherProfile?.officeLocation && (
                    <p className="text-red-500 text-sm mt-1">{errors.teacherProfile.officeLocation.message}</p>
                  )}
                </div>

                {/* Office Hours */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Horaires de permanence
                  </label>
                  {isEditing ? (
                    <input
                      {...register('teacherProfile.officeHours', {
                        maxLength: { value: 255, message: '255 caractères maximum' }
                      })}
                      type="text"
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Ex: Mardi 10h-12h, Jeudi 14h-16h"
                    />
                  ) : (
                    <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg">
                      {profileData?.teacherProfile?.officeHours || 'Non renseigné'}
                    </div>
                  )}
                  {errors.teacherProfile?.officeHours && (
                    <p className="text-red-500 text-sm mt-1">{errors.teacherProfile.officeHours.message}</p>
                  )}
                </div>

                {/* Expertise */}
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Domaines d'expertise
                  </label>
                  {isEditing ? (
                    <textarea
                      {...register('teacherProfile.expertise')}
                      rows={3}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Ex: Réseaux, Cloud Computing, Sécurité"
                    />
                  ) : (
                    <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg whitespace-pre-line">
                      {profileData?.teacherProfile?.expertise || 'Non renseigné'}
                    </div>
                  )}
                </div>

                {/* Bio */}
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Biographie / Présentation
                  </label>
                  {isEditing ? (
                    <textarea
                      {...register('teacherProfile.bio')}
                      rows={4}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Présentez brièvement votre parcours et vos responsabilités"
                    />
                  ) : (
                    <div className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-lg whitespace-pre-line min-h-[100px]">
                      {profileData?.teacherProfile?.bio || 'Non renseigné'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Account Info */}
          <div className="border-t pt-6">
            <h3 className="text-lg font-semibold text-gray-800 mb-4">Informations du compte</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
                <Calendar className="w-5 h-5 text-[#005B9A]" />
                <div>
                  <p className="text-sm text-gray-600">Membre depuis</p>
                  <p className="font-medium text-gray-800">
                    {profileData?.createdAt ? new Date(profileData.createdAt).toLocaleDateString('fr-FR') : 'N/A'}
                  </p>
                </div>
              </div>
              
              <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
                <CheckCircle className="w-5 h-5 text-green-500" />
                <div>
                  <p className="text-sm text-gray-600">Statut</p>
                  <p className="font-medium text-gray-800">
                    {profileData?.isActive ? 'Actif' : 'Inactif'}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          {isEditing && (
            <div className="flex items-center gap-4 pt-6 border-t">
              <button
                type="submit"
                disabled={isLoading}
                className="flex items-center gap-2 px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors disabled:opacity-50"
              >
                <Save className="w-4 h-4" />
                {isLoading ? 'Sauvegarde...' : 'Sauvegarder'}
              </button>
              <button
                type="button"
                onClick={handleCancel}
                className="flex items-center gap-2 px-6 py-3 bg-gray-500 text-white rounded-lg hover:bg-gray-600 transition-colors"
              >
                <X className="w-4 h-4" />
                Annuler
              </button>
            </div>
          )}
        </form>
      </div>

      {/* Security Notice */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-blue-600 mt-0.5" />
          <div>
            <h4 className="font-medium text-blue-800">Sécurité</h4>
            <p className="text-sm text-blue-700 mt-1">
              Vos informations sont sécurisées et ne sont partagées avec personne. 
              Si vous changez votre mot de passe, vous devrez vous reconnecter.
            </p>
          </div>
        </div>
      </div>
      </div>
    </ErrorBoundary>
  );
};

export default Profile;
