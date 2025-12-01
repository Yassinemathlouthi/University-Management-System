import React, { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';
import api from '../services/api';
import ErrorBoundary from '../components/ErrorBoundary';
import { Users, Plus, Trash2, Search, Shield, GraduationCap, Briefcase, UserCircle, X, AlertCircle, RefreshCw } from 'lucide-react';

const AdminUsers = () => {
  const [users, setUsers] = useState([]);
  const [roles, setRoles] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState('all'); // New: role filter state
  const [showModal, setShowModal] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [selectedRoleId, setSelectedRoleId] = useState('');
  const [error, setError] = useState(null);
  const abortControllerRef = useRef(null);
  const toastIdRef = useRef(null);

  useEffect(() => {
    fetchData();
    
    // Cleanup: cancel requests on unmount
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [roleFilter]); // Re-fetch when role filter changes

  const fetchData = async () => {
    // Cancel previous request if still pending
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    
    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setError(null);
    
    try {
      // Use Promise.allSettled to handle errors gracefully
      const userParams = roleFilter && roleFilter !== 'all' ? `?role=${roleFilter}` : '';
      const results = await Promise.allSettled([
        api.get(`/api/users${userParams}`),
        api.get('/api/roles')
      ]);
      
      // Process each result independently
      const [usersResult, rolesResult] = results;
      
      // Update users
      if (usersResult.status === 'fulfilled') {
        setUsers(usersResult.value.data || []);
      } else {
        console.error('Error fetching users:', usersResult.reason);
        // Keep existing users if available
      }
      
      // Update roles
      if (rolesResult.status === 'fulfilled') {
        setRoles(rolesResult.value.data || []);
      } else {
        console.error('Error fetching roles:', rolesResult.reason);
        // Keep existing roles if available
      }
      
      // Check if all requests failed
      const failedCount = results.filter(r => r.status === 'rejected').length;
      if (failedCount > 0) {
        if (failedCount === results.length) {
          setError('Erreur lors du chargement des données. Vérifiez votre connexion.');
        } else {
          setError(`Certaines données n'ont pas pu être chargées (${failedCount}/${results.length}).`);
        }
        
        // Only show toast if not already shown and not a service error
        if (!toastIdRef.current) {
          const hasServiceError = results.some(r => r.status === 'rejected' && r.reason?.errorType === 'service');
          if (!hasServiceError) {
            toastIdRef.current = toast.error('Erreur lors du chargement des données', {
              id: 'admin-users-error'
            });
            setTimeout(() => { toastIdRef.current = null; }, 5000);
          }
        }
      } else {
        setError(null);
      }
    } catch (error) {
      // Don't update state if request was aborted
      if (error.name === 'AbortError' || error.name === 'CanceledError') {
        return;
      }
      
      console.error('Error fetching data:', error);
      setError(error.message || 'Erreur lors du chargement des données');
      
      if (!toastIdRef.current && error.errorType !== 'service') {
        toastIdRef.current = toast.error('Erreur lors du chargement des données', {
          id: 'admin-users-error'
        });
        setTimeout(() => { toastIdRef.current = null; }, 5000);
      }
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  };

  const handleAssignRole = async () => {
    if (!selectedRoleId) {
      toast.error('Veuillez sélectionner un rôle');
      return;
    }

    try {
      await api.post(`/api/users/${selectedUser.id}/roles`, { roleId: selectedRoleId });
      toast.success('Rôle attribué avec succès !');
      setShowModal(false);
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de l\'attribution');
    }
  };

  const handleRemoveRole = async (userId, roleId, roleName) => {
    if (!confirm(`Êtes-vous sûr de vouloir retirer le rôle "${roleName}" ?`)) return;

    try {
      await api.delete(`/api/users/${userId}/roles/${roleId}`);
      toast.success('Rôle retiré avec succès !');
      fetchData();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors du retrait');
    }
  };

  const getRoleIcon = (roleCode) => {
    switch (roleCode) {
      case 'admin': return <Shield size={16} />;
      case 'teacher': return <Users size={16} />;
      case 'student': return <GraduationCap size={16} />;
      case 'staff': return <Briefcase size={16} />;
      default: return <UserCircle size={16} />;
    }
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

  const filteredUsers = users.filter(user => 
    user.email?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.firstName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.lastName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.first_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.last_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <ErrorBoundary message="Une erreur est survenue lors du chargement des utilisateurs.">
      {isLoading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
        </div>
      ) : (
        <div>
          {error && (
            <div className="mb-4 p-4 bg-yellow-50 border-l-4 border-yellow-400 rounded">
              <p className="text-yellow-800">{error}</p>
              <button
                onClick={fetchData}
                className="mt-2 text-sm text-yellow-600 hover:text-yellow-800 underline"
              >
                Réessayer
              </button>
            </div>
          )}
          
          {/* Header */}
          <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Gestion des Utilisateurs</h1>
          <p className="text-gray-600">Gérez les utilisateurs et leurs rôles</p>
        </div>
        <div className="text-right">
          <div className="text-4xl font-bold text-[#005B9A]">{users.length}</div>
          <div className="text-sm text-gray-600">Utilisateurs</div>
        </div>
      </div>

      {/* Search Bar and Role Filter */}
      <div className="mb-6 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Rechercher un utilisateur..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
          />
        </div>
        
        {/* Role Filter */}
        <div className="relative">
          <Shield className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="w-full pl-12 pr-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent appearance-none bg-white"
          >
            <option value="all">Tous les rôles</option>
            {roles.map((role) => (
              <option key={role.code} value={role.code}>
                {role.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Users Table */}
      <div className="bg-white rounded-2xl shadow-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="bg-gradient-to-r from-[#005B9A] to-[#00B8D4] text-white">
              <tr>
                <th className="px-6 py-4 text-left">Utilisateur</th>
                <th className="px-6 py-4 text-left">Email</th>
                <th className="px-6 py-4 text-left">Rôles</th>
                <th className="px-6 py-4 text-left">Statut</th>
                <th className="px-6 py-4 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {filteredUsers.map((user) => (
                <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                  <td className="px-6 py-4">
                    <div className="font-semibold text-gray-800">
                      {user.first_name || user.firstName} {user.last_name || user.lastName}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-600">{user.email}</td>
                  <td className="px-6 py-4">
                    <div className="flex flex-wrap gap-2">
                      {(user.role_codes && user.role_codes.length > 0) ? (
                        user.role_codes.map((roleCode, index) => {
                          const roleId = user.role_ids ? user.role_ids[index] : null;
                          const roleName = user.role_names ? user.role_names[index] : roleCode;
                          return (
                            <div key={index} className="group relative">
                              <span className={`inline-flex items-center gap-1 px-3 py-1 bg-gradient-to-r ${getRoleColor(roleCode)} text-white text-xs font-semibold rounded-full`}>
                                {getRoleIcon(roleCode)}
                                {roleName}
                                {/* Remove role button - only show if user has multiple roles or is not the only admin */}
                                {roleId && (
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      handleRemoveRole(user.id, roleId, roleName);
                                    }}
                                    className="ml-1 hover:bg-white/20 rounded-full p-0.5 transition-colors"
                                    title="Retirer ce rôle"
                                  >
                                    <X size={12} />
                                  </button>
                                )}
                              </span>
                            </div>
                          );
                        })
                      ) : (
                        <span className="text-gray-400 text-sm">Aucun rôle</span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4">
                    <span className={`px-3 py-1 rounded-full text-xs font-semibold ${user.is_active ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                      {user.is_active ? 'Actif' : 'Inactif'}
                    </span>
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex justify-center gap-2">
                      <button
                        onClick={() => {
                          setSelectedUser(user);
                          setSelectedRoleId('');
                          setShowModal(true);
                        }}
                        className="px-4 py-2 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] text-white rounded-lg text-sm font-semibold hover:from-[#00B8D4] hover:to-[#005B9A] transition-all flex items-center gap-2"
                      >
                        <Plus size={16} />
                        Attribuer rôle
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {filteredUsers.length === 0 && (
          <div className="text-center py-12 text-gray-500">
            Aucun utilisateur trouvé
          </div>
        )}
      </div>

      {/* Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 max-w-md w-full shadow-2xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-4">
              Attribuer un rôle
            </h2>
            <p className="text-gray-600 mb-2">
              Utilisateur: <span className="font-semibold">{selectedUser?.first_name} {selectedUser?.last_name}</span>
            </p>
            
            {/* Show current roles */}
            {selectedUser?.role_codes && selectedUser.role_codes.length > 0 && (
              <div className="mb-4 p-3 bg-blue-50 rounded-lg">
                <p className="text-sm text-gray-700 mb-2">Rôles actuels:</p>
                <div className="flex flex-wrap gap-2">
                  {selectedUser.role_codes.map((code, idx) => (
                    <span key={idx} className={`inline-flex items-center gap-1 px-2 py-1 bg-gradient-to-r ${getRoleColor(code)} text-white text-xs font-semibold rounded-full`}>
                      {getRoleIcon(code)}
                      {selectedUser.role_names[idx]}
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div className="mb-6">
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Sélectionner un rôle à ajouter
              </label>
              <select
                value={selectedRoleId}
                onChange={(e) => setSelectedRoleId(e.target.value)}
                className="w-full px-4 py-3 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
              >
                <option value="">-- Choisir un rôle --</option>
                {roles
                  .filter(role => !selectedUser?.role_ids?.includes(role.id))
                  .map((role) => (
                    <option key={role.id} value={role.id}>
                      {role.name} ({role.code})
                    </option>
                  ))}
              </select>
              <p className="mt-2 text-xs text-gray-500">
                💡 Vous pouvez attribuer plusieurs rôles à un utilisateur pour lui donner accès à plusieurs sections
              </p>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 px-4 py-3 border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-all"
              >
                Annuler
              </button>
              <button
                onClick={handleAssignRole}
                className="flex-1 px-4 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] text-white rounded-xl font-semibold hover:from-[#00B8D4] hover:to-[#005B9A] transition-all"
              >
                Attribuer
              </button>
            </div>
          </div>
        </div>
      )}
        </div>
      )}
    </ErrorBoundary>
  );
};

export default AdminUsers;

