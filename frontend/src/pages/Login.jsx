import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { login as loginUser, getStoredUser, isAuthenticated } from '../lib/auth';
import { useAuth } from '../context/AuthProvider';
import { GraduationCap, Users, Briefcase, Shield, Mail, Lock, Eye, EyeOff } from 'lucide-react';

const Login = () => {
  const navigate = useNavigate();
  const { user, refreshUser, loading } = useAuth();
  const [selectedRole, setSelectedRole] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const hasNavigatedRef = useRef(false); // Track if we've already navigated
  const { register, handleSubmit, formState: { errors } } = useForm();

  // Redirect if user is already authenticated (from context or localStorage)
  // BUT: Don't redirect if we're in the middle of logging in (isLoading) or already navigated
  useEffect(() => {
    // Don't redirect while login form submission is in progress
    if (isLoading) return;
    
    // Don't redirect if we've already initiated navigation
    if (hasNavigatedRef.current) return;
    
    // Check localStorage FIRST (most reliable)
    const storedUser = getStoredUser();
    const hasAuth = isAuthenticated();
    
    // If we have user in localStorage with token, redirect immediately
    // Don't wait for AuthProvider to load
    if (storedUser && hasAuth) {
      console.log('Login: User already authenticated, redirecting...');
      hasNavigatedRef.current = true;
      navigate('/', { replace: true });
      return;
    }
    
    // Also check context user (for cases where context has loaded)
    if (!loading && user && hasAuth) {
      console.log('Login: User authenticated via context, redirecting...');
      hasNavigatedRef.current = true;
      navigate('/', { replace: true });
    }
  }, [user, loading, isLoading, navigate]);

  const roles = [
    { 
      id: 'student', 
      name: 'Étudiant', 
      icon: GraduationCap,
      gradient: 'from-[#005B9A] to-[#0077B6]',
      hoverGradient: 'hover:from-[#0077B6] hover:to-[#005B9A]',
      iconBg: 'bg-gradient-to-br from-[#005B9A] to-[#0077B6]',
      description: 'Accéder à mon espace étudiant'
    },
    { 
      id: 'teacher', 
      name: 'Enseignant', 
      icon: Users,
      gradient: 'from-[#00B8D4] to-[#00ACC1]',
      hoverGradient: 'hover:from-[#00ACC1] hover:to-[#00B8D4]',
      iconBg: 'bg-gradient-to-br from-[#00B8D4] to-[#00ACC1]',
      description: 'Espace enseignant'
    },
    { 
      id: 'staff', 
      name: 'Personnel', 
      icon: Briefcase,
      gradient: 'from-[#FFD100] to-[#FFC107]',
      hoverGradient: 'hover:from-[#FFC107] hover:to-[#FFD100]',
      iconBg: 'bg-gradient-to-br from-[#FFD100] to-[#FFC107]',
      description: 'Espace personnel administratif'
    },
    { 
      id: 'admin', 
      name: 'Administrateur', 
      icon: Shield,
      gradient: 'from-gray-700 to-gray-900',
      hoverGradient: 'hover:from-gray-900 hover:to-gray-700',
      iconBg: 'bg-gradient-to-br from-gray-700 to-gray-900',
      description: 'Administration système'
    }
  ];

  const onSubmit = async (data) => {
    setIsLoading(true);
    try {
      const { data: result, error } = await loginUser(data.email, data.password);

      if (error) {
        toast.error(error.message || 'Email ou mot de passe incorrect');
        setIsLoading(false);
        return;
      }

      if (!result.user) {
        toast.error('Erreur lors de la connexion');
        setIsLoading(false);
        return;
      }

      // Check if user has the selected role (if role was selected)
      const userRoles = result.user?.roles ? result.user.roles.map(r => r.code || r) : [];
      if (selectedRole && result.user && !userRoles.includes(selectedRole)) {
        toast.error(`Vous n'avez pas les permissions pour accéder à cet espace`);
        setIsLoading(false);
        
        // Store user data temporarily and redirect to access denied page
        localStorage.setItem('user', JSON.stringify(result.user));
        localStorage.setItem('accessToken', result.token || result.access_token);
        
        setTimeout(() => {
          navigate('/access-denied', { replace: true });
        }, 100);
        return;
      }

      toast.success(`Bienvenue ${result.user.firstName || result.user.first_name || 'Utilisateur'} !`);
      
      // Verify user is stored in localStorage (should be done by login function)
      const storedUser = getStoredUser();
      const hasToken = isAuthenticated();
      
      if (!storedUser || !hasToken) {
        console.error('Login: User or token not found in localStorage after login');
        toast.error('Erreur lors de la sauvegarde des données utilisateur');
        setIsLoading(false);
        return;
      }
      
      console.log('Login: User and token stored successfully, redirecting...');
      
      // Mark that we're navigating to prevent useEffect from interfering
      hasNavigatedRef.current = true;
      
      setIsLoading(false);
      
      // CRITICAL: Refresh auth context FIRST, then navigate
      // This ensures AuthProvider has the user before ProtectedRoute checks
      try {
        await refreshUser();
        console.log('Login: Auth context refreshed, navigating...');
      } catch (err) {
        console.warn('Login: Error refreshing user context (non-critical):', err);
        // Continue with navigation even if refresh fails - localStorage has the data
      }
      
      // Use React Router navigate - ProtectedRoute will check localStorage immediately
      // Small delay to ensure toast is visible and state updates are complete
      setTimeout(() => {
        console.log('Login: Navigating to dashboard with role context:', selectedRole);
        navigate('/', { 
          replace: true,
          state: { roleContext: selectedRole }
        });
      }, 100);

    } catch (error) {
      console.error('Login error:', error);
      toast.error('Une erreur est survenue lors de la connexion');
      setIsLoading(false);
    }
  };

  const currentRole = roles.find(r => r.id === selectedRole);

  // Check localStorage for immediate auth check (don't wait for context)
  const storedUser = getStoredUser();
  const hasAuth = isAuthenticated();
  
  // Show loading if we've initiated navigation (prevents form flash during redirect)
  if (hasNavigatedRef.current) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#005B9A] via-[#00B8D4] to-[#0077B6]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }
  
  // Show loading while checking authentication (only if no localStorage data)
  if (loading && !storedUser) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#005B9A] via-[#00B8D4] to-[#0077B6]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  // If user is already authenticated (from context or localStorage), don't show login form
  // useEffect will handle the redirect
  if (user || (storedUser && hasAuth)) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-[#005B9A] via-[#00B8D4] to-[#0077B6]">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center relative overflow-hidden bg-gradient-to-br from-[#005B9A] via-[#00B8D4] to-[#0077B6]">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden">
        {/* ISET Tozeur wave pattern */}
        <svg className="absolute bottom-0 left-0 w-full opacity-20" viewBox="0 0 1440 320" preserveAspectRatio="none">
          <path fill="#FFD100" fillOpacity="0.3" d="M0,96L48,112C96,128,192,160,288,160C384,160,480,128,576,122.7C672,117,768,139,864,144C960,149,1056,139,1152,122.7C1248,107,1344,85,1392,74.7L1440,64L1440,320L1392,320C1344,320,1248,320,1152,320C1056,320,960,320,864,320C768,320,672,320,576,320C480,320,384,320,288,320C192,320,96,320,48,320L0,320Z"></path>
        </svg>
        
        {/* Floating orbs */}
        <div className="absolute top-20 left-10 w-72 h-72 bg-[#FFD100] rounded-full mix-blend-multiply filter blur-3xl opacity-20 animate-blob"></div>
        <div className="absolute top-40 right-10 w-72 h-72 bg-[#00B8D4] rounded-full mix-blend-multiply filter blur-3xl opacity-20 animate-blob animation-delay-2000"></div>
        <div className="absolute -bottom-8 left-20 w-72 h-72 bg-[#005B9A] rounded-full mix-blend-multiply filter blur-3xl opacity-20 animate-blob animation-delay-4000"></div>
      </div>

      <div className="relative z-10 w-full max-w-6xl px-4 py-8">
        {/* Header */}
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-4 mb-6">
            <div className="w-20 h-20 bg-white rounded-2xl shadow-2xl flex items-center justify-center">
              <GraduationCap size={48} className="text-[#005B9A]" />
            </div>
            <div className="text-left">
              <h1 className="text-4xl font-bold text-white drop-shadow-lg">ISET Tozeur</h1>
              <p className="text-white/90 text-lg">Institut Supérieur des Études Technologiques</p>
            </div>
          </div>
        </div>

        {!selectedRole ? (
          /* Role Selection */
          <div className="max-w-5xl mx-auto">
            <h2 className="text-3xl font-bold text-white text-center mb-8">
              Choisissez votre espace
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              {roles.map((role) => {
                const Icon = role.icon;
                return (
                  <button
                    key={role.id}
                    onClick={() => setSelectedRole(role.id)}
                    className="group relative bg-white/95 backdrop-blur-xl rounded-3xl p-8 shadow-2xl hover:shadow-3xl transform hover:scale-105 transition-all duration-300 hover:-translate-y-2"
                  >
                    <div className="flex flex-col items-center text-center space-y-4">
                      <div className={`w-20 h-20 ${role.iconBg} rounded-2xl flex items-center justify-center shadow-lg transform group-hover:rotate-6 transition-transform duration-300`}>
                        <Icon size={40} className="text-white" />
                      </div>
                      <h3 className="text-2xl font-bold text-gray-800">{role.name}</h3>
                      <p className="text-sm text-gray-600">{role.description}</p>
                      <div className={`mt-4 px-6 py-2 bg-gradient-to-r ${role.gradient} text-white rounded-full text-sm font-semibold opacity-0 group-hover:opacity-100 transition-opacity duration-300`}>
                        Se connecter
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          /* Login Form */
          <div className="max-w-md mx-auto">
            <button
              onClick={() => setSelectedRole(null)}
              className="mb-6 text-white hover:text-[#FFD100] transition-colors flex items-center gap-2"
            >
              ← Retour aux espaces
            </button>

            <div className="bg-white/95 backdrop-blur-xl rounded-3xl shadow-2xl p-8">
              {/* Role Header */}
              <div className="text-center mb-8">
                <div className={`w-16 h-16 ${currentRole.iconBg} rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-lg`}>
                  <currentRole.icon size={32} className="text-white" />
                </div>
                <h2 className="text-2xl font-bold text-gray-800">
                  Connexion {currentRole.name}
                </h2>
                <p className="text-gray-600 mt-2">{currentRole.description}</p>
              </div>

              {/* Login Form */}
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-6">
                {/* Email */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Email
                  </label>
                  <div className="relative">
                    <Mail className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                    <input
                      {...register('email', { 
                        required: 'L\'email est requis',
                        pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: 'Email invalide' }
                      })}
                      type="email"
                      className="w-full pl-12 pr-4 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all bg-gray-50"
                      placeholder="votre.email@exemple.com"
                      disabled={isLoading}
                    />
                  </div>
                  {errors.email && (
                    <p className="mt-2 text-sm text-red-600">{errors.email.message}</p>
                  )}
                </div>

                {/* Password */}
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Mot de passe
                  </label>
                  <div className="relative">
                    <Lock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                    <input
                      {...register('password', { 
                        required: 'Le mot de passe est requis'
                      })}
                      type={showPassword ? 'text' : 'password'}
                      className="w-full pl-12 pr-12 py-3.5 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all bg-gray-50"
                      placeholder="••••••••"
                      disabled={isLoading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    >
                      {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                    </button>
                  </div>
                  {errors.password && (
                    <p className="mt-2 text-sm text-red-600">{errors.password.message}</p>
                  )}
                </div>

                {/* Submit Button */}
                <button
                  type="submit"
                  disabled={isLoading}
                  className={`w-full bg-gradient-to-r ${currentRole.gradient} ${currentRole.hoverGradient} text-white py-4 rounded-xl font-bold text-lg shadow-xl hover:shadow-2xl transform hover:-translate-y-1 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none`}
                >
                  {isLoading ? (
                    <span className="flex items-center justify-center gap-3">
                      <svg className="animate-spin h-5 w-5" viewBox="0 0 24 24">
                        <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                        <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
                      </svg>
                      Connexion en cours...
                    </span>
                  ) : (
                    'Se connecter'
                  )}
                </button>

                
              </form>
            </div>
          </div>
        )}
      </div>

      <style jsx="true">{`
        @keyframes blob {
          0% {
            transform: translate(0px, 0px) scale(1);
          }
          33% {
            transform: translate(30px, -50px) scale(1.1);
          }
          66% {
            transform: translate(-20px, 20px) scale(0.9);
          }
          100% {
            transform: translate(0px, 0px) scale(1);
          }
        }
        .animate-blob {
          animation: blob 7s infinite;
        }
        .animation-delay-2000 {
          animation-delay: 2s;
        }
        .animation-delay-4000 {
          animation-delay: 4s;
        }
      `}</style>
    </div>
  );
};

export default Login;
