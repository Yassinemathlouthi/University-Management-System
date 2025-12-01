import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Shield, Lock, LogOut } from 'lucide-react';

const AccessDenied = () => {
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('accessToken');
    localStorage.removeItem('user');
    navigate('/login');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full bg-white rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-red-500 to-orange-500 p-8 text-center">
          <div className="w-20 h-20 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Shield size={40} className="text-white" />
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Accès Refusé</h1>
          <p className="text-white/90">Vous n'avez pas les permissions nécessaires</p>
        </div>

        {/* Content */}
        <div className="p-8">
          <div className="text-center mb-8">
            <Lock size={48} className="text-gray-400 mx-auto mb-4" />
            <h2 className="text-xl font-bold text-gray-800 mb-2">
              Accès Administrateur Requis
            </h2>
            <p className="text-gray-600">
              Cette application est réservée aux administrateurs de l'ISET Tozeur.
              Veuillez contacter votre administrateur système pour obtenir l'accès.
            </p>
          </div>

          {/* Info Box */}
          <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4 mb-6">
            <p className="text-sm text-gray-700">
              <span className="font-semibold">Note:</span> Seuls les comptes avec le rôle "Administrateur" 
              peuvent accéder à cette application.
            </p>
          </div>

          {/* Actions */}
          <div className="space-y-3">
            <button
              onClick={handleLogout}
              className="w-full bg-gradient-to-r from-red-500 to-orange-500 hover:from-orange-500 hover:to-red-500 text-white py-3 rounded-xl font-semibold transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
            >
              <LogOut size={20} />
              Se Déconnecter
            </button>
            
            <button
              onClick={() => navigate('/login')}
              className="w-full border-2 border-gray-300 text-gray-700 py-3 rounded-xl font-semibold hover:bg-gray-50 transition-all flex items-center justify-center gap-2"
            >
              Retour à la Connexion
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="bg-gray-50 px-8 py-4 text-center text-sm text-gray-500">
          <p>Institut Supérieur des Études Technologiques de Tozeur</p>
          <p className="mt-1">© 2025 ISET Tozeur - Tous droits réservés</p>
        </div>
      </div>
    </div>
  );
};

export default AccessDenied;

