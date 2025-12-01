import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import api from '../services/api';
import { Shield, Plus, Edit, Trash2, Users, X, AlertCircle, RefreshCw } from 'lucide-react';

const AdminRoles = () => {
  const [roles, setRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingRole, setEditingRole] = useState(null);
  const [formData, setFormData] = useState({ code: '', name: '' });

  useEffect(() => {
    fetchRoles();
  }, []);

  const fetchRoles = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await api.get('/api/roles');
      setRoles(response.data || []);
      setError(null);
    } catch (error) {
      console.error('Error fetching roles:', error);
      setError('Erreur lors du chargement des rôles');
      toast.error('Erreur lors du chargement des rôles');
      // Keep existing roles if available
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    
    if (!formData.code || !formData.name) {
      toast.error('Le code et le nom sont requis');
      return;
    }

    try {
      if (editingRole) {
        await api.put(`/api/roles/${editingRole.id}`, formData);
        toast.success('Rôle modifié avec succès !');
      } else {
        await api.post('/api/roles', formData);
        toast.success('Rôle créé avec succès !');
      }
      
      setShowModal(false);
      setEditingRole(null);
      setFormData({ code: '', name: '' });
      fetchRoles();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de l\'opération');
    }
  };

  const handleDelete = async (roleId, role) => {
    if (role.is_system) {
      toast.error('Impossible de supprimer un rôle système');
      return;
    }

    if (!confirm('Êtes-vous sûr de vouloir supprimer ce rôle ?')) return;

    try {
      await api.delete(`/api/roles/${roleId}`);
      toast.success('Rôle supprimé avec succès !');
      fetchRoles();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de la suppression');
    }
  };

  const openEditModal = (role) => {
    setEditingRole(role);
    setFormData({ code: role.code, name: role.name });
    setShowModal(true);
  };

  const openCreateModal = () => {
    setEditingRole(null);
    setFormData({ code: '', name: '' });
    setShowModal(true);
  };

  const getRoleColor = (roleCode) => {
    switch (roleCode) {
      case 'admin': return 'from-red-500 to-orange-500';
      case 'teacher': return 'from-[#00B8D4] to-[#00ACC1]';
      case 'student': return 'from-[#005B9A] to-[#0077B6]';
      case 'staff': return 'from-[#FFD100] to-[#FFC107]';
      default: return 'from-purple-500 to-purple-600';
    }
  };

  const getRoleIcon = (role) => {
    return role.is_system ? '🔒' : '⭐';
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-800 mb-2">Gestion des Rôles</h1>
            <p className="text-gray-600">Créez et gérez les rôles du système</p>
          </div>
          <button
            onClick={openCreateModal}
            className="px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] text-white rounded-xl font-semibold hover:from-[#00B8D4] hover:to-[#005B9A] transition-all shadow-lg hover:shadow-xl flex items-center gap-2"
          >
            <Plus size={20} />
            Créer un rôle
          </button>
        </div>
        <div className="bg-blue-50 border-l-4 border-blue-400 p-4 rounded-lg">
          <p className="text-sm text-blue-800">
            💡 <strong>Astuce:</strong> Survolez les rôles pour afficher les options de modification. Seuls les rôles personnalisés peuvent être supprimés (🔒 = rôle système protégé contre la suppression).
          </p>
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
              onClick={fetchRoles}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Roles Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {roles.map((role) => (
          <div
            key={role.id}
            className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100 hover:shadow-2xl transition-all duration-300 group"
          >
            {/* Role Header */}
            <div className="flex items-center justify-between mb-4">
              <div className={`w-12 h-12 bg-gradient-to-br ${getRoleColor(role.code)} rounded-xl flex items-center justify-center shadow-lg text-2xl`}>
                {getRoleIcon(role)}
              </div>
              <div className="flex gap-2 opacity-0 group-hover:opacity-100 transition-opacity duration-200">
                <button
                  onClick={() => openEditModal(role)}
                  className="p-2 bg-blue-100 text-blue-600 rounded-lg hover:bg-blue-200 transition-colors flex items-center gap-1"
                  title="Modifier ce rôle"
                >
                  <Edit size={16} />
                </button>
                {!role.is_system && (
                  <button
                    onClick={() => handleDelete(role.id, role)}
                    className="p-2 bg-red-100 text-red-600 rounded-lg hover:bg-red-200 transition-colors flex items-center gap-1"
                    title="Supprimer ce rôle"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </div>
            </div>

            {/* Role Info */}
            <h3 className="text-xl font-bold text-gray-800 mb-1">{role.name}</h3>
            <p className="text-sm text-gray-500 mb-4">
              Code: <span className="font-mono font-semibold">{role.code}</span>
            </p>

            {/* User Count */}
            <div className="flex items-center gap-2 text-gray-600 mb-4">
              <Users size={16} />
              <span className="text-sm">
                {role.user_count || 0} utilisateur{role.user_count !== 1 ? 's' : ''}
              </span>
            </div>

            {/* System Role Badge */}
            {role.is_system && (
              <div className="mt-4 pt-4 border-t border-gray-200">
                <span className="text-xs text-gray-500 flex items-center gap-1">
                  🔒 Rôle système (non modifiable)
                </span>
              </div>
            )}
          </div>
        ))}
      </div>

      {roles.length === 0 && (
        <div className="text-center py-12 text-gray-500">
          Aucun rôle trouvé
        </div>
      )}

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-2xl font-bold text-gray-800">
                {editingRole ? 'Modifier le rôle' : 'Créer un rôle'}
              </h2>
              <button
                onClick={() => setShowModal(false)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Code */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Code <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.code}
                  onChange={(e) => setFormData({ ...formData, code: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent font-mono"
                  placeholder="moderator"
                  required
                />
                <p className="mt-1 text-xs text-gray-500">
                  Identifiant unique (lettres minuscules, sans espaces)
                </p>
              </div>

              {/* Name */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Nom <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                  placeholder="Modérateur"
                  required
                />
                <p className="mt-1 text-xs text-gray-500">
                  Nom affiché du rôle
                </p>
              </div>

              {/* Buttons */}
              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-all"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 px-4 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] text-white rounded-xl font-semibold hover:from-[#00B8D4] hover:to-[#005B9A] transition-all"
                >
                  {editingRole ? 'Modifier' : 'Créer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminRoles;

