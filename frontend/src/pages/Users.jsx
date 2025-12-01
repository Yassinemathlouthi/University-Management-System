import React, { useState, useEffect } from 'react';
import { Search, Plus, Edit2, Trash2, X, Eye, EyeOff, RefreshCw } from 'lucide-react';
import api from '../services/api';

function Users() {
  const [activeTab, setActiveTab] = useState('teachers');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [modalMode, setModalMode] = useState('create'); // 'create' or 'edit'
  const [selectedUser, setSelectedUser] = useState(null);
  const [showPassword, setShowPassword] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    first_name: '',
    last_name: '',
    phone: '',
    role_code: 'teacher',
    // Teacher fields
    teacher_number: '',
    department_id: '',
    specialization: '',
    hire_date: '',
    office_location: '',
    office_hours: '',
    // Student fields
    student_number: '',
    program_id: '',
    level_id: '',
    group_id: '',
    enrollment_date: '',
    date_of_birth: '',
    place_of_birth: '',
    nationality: '',
    address: '',
    emergency_contact: '',
    emergency_phone: ''
  });

  // Dropdown options
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [levels, setLevels] = useState([]);
  const [groups, setGroups] = useState([]);

  // Validation errors
  const [errors, setErrors] = useState({});

  // Tab configuration
  const tabs = [
    { key: 'teachers', label: 'Enseignants', icon: '👨‍🏫', roleCode: 'teacher' },
    { key: 'students', label: 'Étudiants', icon: '🎓', roleCode: 'student' },
    { key: 'staff', label: 'Personnel', icon: '👔', roleCode: 'staff' },
    { key: 'admins', label: 'Administrateurs', icon: '👑', roleCode: 'admin' }
  ];

  useEffect(() => {
    fetchUsers();
    fetchDropdownData();
  }, [activeTab]);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const currentTab = tabs.find(t => t.key === activeTab);
      const response = await api.get(`/api/users?role=${currentTab.roleCode}`);
      setUsers(response.data);
    } catch (error) {
      console.error('Error fetching users:', error);
      alert('Erreur lors du chargement des utilisateurs');
    } finally {
      setLoading(false);
    }
  };

  const fetchDropdownData = async () => {
    try {
      const [deptsRes, progsRes, levelsRes, groupsRes] = await Promise.all([
        api.get('/api/departments'),
        api.get('/api/programs'),
        api.get('/api/levels'),
        api.get('/api/groups')
      ]);
      setDepartments(deptsRes.data);
      setPrograms(progsRes.data);
      setLevels(levelsRes.data.sort((a, b) => a.ordinal - b.ordinal));
      setGroups(groupsRes.data);
    } catch (error) {
      console.error('Error fetching dropdown data:', error);
    }
  };

  const openCreateModal = () => {
    const currentTab = tabs.find(t => t.key === activeTab);
    setModalMode('create');
    setSelectedUser(null);
    setFormData({
      email: '',
      password: '',
      first_name: '',
      last_name: '',
      phone: '',
      role_code: currentTab.roleCode,
      teacher_number: '',
      department_id: '',
      specialization: '',
      hire_date: '',
      office_location: '',
      office_hours: '',
      student_number: '',
      program_id: '',
      level_id: '',
      group_id: '',
      enrollment_date: new Date().toISOString().split('T')[0],
      date_of_birth: '',
      place_of_birth: '',
      nationality: '',
      address: '',
      emergency_contact: '',
      emergency_phone: ''
    });
    setErrors({});
    setShowPassword(false);
    setShowModal(true);
  };

  const openEditModal = async (user) => {
    setModalMode('edit');
    setSelectedUser(user);
    
    // Fetch full user details
    try {
      const response = await api.get(`/api/users/${user.id}`);
      const userData = response.data;
      
      setFormData({
        email: userData.email || '',
        password: '', // Don't populate password for edit
        first_name: userData.first_name || '',
        last_name: userData.last_name || '',
        phone: userData.phone || '',
        role_code: userData.role_codes[0] || 'teacher',
        // Teacher fields
        teacher_number: userData.profile?.teacher?.teacher_number || '',
        department_id: userData.profile?.teacher?.department_id || '',
        specialization: userData.profile?.teacher?.specialization || '',
        hire_date: userData.profile?.teacher?.hire_date || '',
        office_location: userData.profile?.teacher?.office_location || '',
        office_hours: userData.profile?.teacher?.office_hours || '',
        // Student fields
        student_number: userData.profile?.student?.student_number || '',
        program_id: userData.profile?.student?.program_id || '',
        level_id: userData.profile?.student?.level_id || '',
        group_id: userData.profile?.student?.group_id || '',
        enrollment_date: userData.profile?.student?.enrollment_date || '',
        date_of_birth: userData.profile?.student?.date_of_birth || '',
        place_of_birth: userData.profile?.student?.place_of_birth || '',
        nationality: userData.profile?.student?.nationality || '',
        address: userData.profile?.student?.address || '',
        emergency_contact: userData.profile?.student?.emergency_contact || '',
        emergency_phone: userData.profile?.student?.emergency_phone || ''
      });
      setErrors({});
      setShowPassword(false);
      setShowModal(true);
    } catch (error) {
      console.error('Error fetching user details:', error);
      alert('Erreur lors du chargement des détails de l\'utilisateur');
    }
  };

  const closeModal = () => {
    setShowModal(false);
    setSelectedUser(null);
    setFormData({});
    setErrors({});
  };

  const validateForm = async () => {
    const newErrors = {};

    // Basic validation
    if (!formData.email) newErrors.email = 'Email requis';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) {
      newErrors.email = 'Format d\'email invalide';
    } else {
      // Check email uniqueness
      try {
        const response = await api.post('/api/users/validate-email', {
          email: formData.email,
          userId: selectedUser?.id
        });
        if (!response.data.available) {
          newErrors.email = 'Cet email est déjà utilisé';
        }
      } catch (error) {
        console.error('Email validation error:', error);
      }
    }

    if (modalMode === 'create' && !formData.password) {
      newErrors.password = 'Mot de passe requis';
    } else if (formData.password && formData.password.length < 6) {
      newErrors.password = 'Minimum 6 caractères';
    }

    if (!formData.first_name) newErrors.first_name = 'Prénom requis';
    if (!formData.last_name) newErrors.last_name = 'Nom requis';

    // Role-specific validation
    if (formData.role_code === 'teacher') {
      if (!formData.department_id) newErrors.department_id = 'Département requis';
    } else if (formData.role_code === 'student') {
      if (!formData.program_id) newErrors.program_id = 'Programme requis';
      if (!formData.level_id) newErrors.level_id = 'Niveau requis';
      if (!formData.enrollment_date) newErrors.enrollment_date = 'Date d\'inscription requise';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!(await validateForm())) {
      return;
    }

    setLoading(true);
    try {
      if (modalMode === 'create') {
        await api.post('/api/users', formData);
        alert('Utilisateur créé avec succès!');
      } else {
        await api.put(`/api/users/${selectedUser.id}`, formData);
        alert('Utilisateur mis à jour avec succès!');
      }
      closeModal();
      fetchUsers();
    } catch (error) {
      console.error('Error saving user:', error);
      const errorMsg = error.response?.data?.message || 'Erreur lors de l\'enregistrement';
      alert(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (user) => {
    if (!confirm(`Êtes-vous sûr de vouloir supprimer ${user.first_name} ${user.last_name}?`)) {
      return;
    }

    setLoading(true);
    try {
      await api.delete(`/api/users/${user.id}`);
      alert('Utilisateur supprimé avec succès!');
      fetchUsers();
    } catch (error) {
      console.error('Error deleting user:', error);
      alert('Erreur lors de la suppression');
    } finally {
      setLoading(false);
    }
  };

  const generateCode = async () => {
    try {
      const response = await api.post('/api/users/generate-code', {
        role_code: formData.role_code
      });
      
      if (formData.role_code === 'teacher') {
        setFormData({ ...formData, teacher_number: response.data.code });
      } else if (formData.role_code === 'student') {
        setFormData({ ...formData, student_number: response.data.code });
      }
    } catch (error) {
      console.error('Error generating code:', error);
      alert('Erreur lors de la génération du code');
    }
  };

  const generateCredentials = async () => {
    if (!formData.role_code) {
      alert('Veuillez d\'abord sélectionner un rôle');
      return;
    }

    try {
      const response = await api.post('/api/users/generate-credentials', {
        role_code: formData.role_code
      });
      
      const { email, password } = response.data;
      setFormData({ ...formData, email, password });
      setShowPassword(true); // Auto-show generated password
      
      alert(`Identifiants générés!\nEmail: ${email}\nMot de passe: ${password}`);
    } catch (error) {
      console.error('Error generating credentials:', error);
      alert('Erreur lors de la génération des identifiants');
    }
  };

  const filteredUsers = users.filter(user => {
    const searchLower = searchTerm.toLowerCase();
    return (
      user.email?.toLowerCase().includes(searchLower) ||
      user.first_name?.toLowerCase().includes(searchLower) ||
      user.last_name?.toLowerCase().includes(searchLower)
    );
  });

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="mb-8">
          <h1 className="text-4xl font-bold text-gray-900 mb-2">
            👥 Gestion des Utilisateurs
          </h1>
          <p className="text-gray-600">
            Gérez tous les utilisateurs de la plateforme par rôle
          </p>
        </div>

        {/* Tabs */}
        <div className="mb-6 flex space-x-2 bg-white rounded-lg p-2 shadow-sm">
          {tabs.map(tab => (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key)}
              className={`flex-1 flex items-center justify-center gap-2 px-6 py-3 rounded-lg font-semibold transition-all ${
                activeTab === tab.key
                  ? 'bg-blue-600 text-white shadow-lg'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
              }`}
            >
              <span className="text-xl">{tab.icon}</span>
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        {/* Search and Actions */}
        <div className="bg-white rounded-lg shadow-sm p-6 mb-6">
          <div className="flex justify-between items-center gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Rechercher par nom, prénom ou email..."
                className="w-full pl-10 pr-4 py-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>
            <button
              onClick={openCreateModal}
              className="flex items-center gap-2 px-6 py-3 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors font-semibold shadow-lg"
            >
              <Plus size={20} />
              Créer Utilisateur
            </button>
            <button
              onClick={fetchUsers}
              className="p-3 bg-gray-200 text-gray-700 rounded-lg hover:bg-gray-300 transition-colors"
              title="Actualiser"
            >
              <RefreshCw size={20} />
            </button>
          </div>
        </div>

        {/* Users Table */}
        <div className="bg-white rounded-lg shadow-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Nom Complet</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Email</th>
                  {activeTab === 'teachers' && (
                    <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">N° Enseignant</th>
                  )}
                  {activeTab === 'students' && (
                    <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">N° Étudiant</th>
                  )}
                  <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Téléphone</th>
                  <th className="px-6 py-4 text-left text-sm font-semibold text-gray-700">Statut</th>
                  <th className="px-6 py-4 text-center text-sm font-semibold text-gray-700">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {loading ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-12 text-center text-gray-500">
                      <div className="flex justify-center items-center">
                        <RefreshCw className="animate-spin mr-2" size={20} />
                        Chargement...
                      </div>
                    </td>
                  </tr>
                ) : filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan="7" className="px-6 py-12 text-center text-gray-500">
                      Aucun utilisateur trouvé
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((user) => (
                    <tr key={user.id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4">
                        <div className="font-semibold text-gray-900">
                          {user.first_name} {user.last_name}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-gray-600">{user.email}</td>
                      {activeTab === 'teachers' && (
                        <td className="px-6 py-4 text-gray-600">
                          <span className="font-mono text-sm bg-blue-100 text-blue-800 px-2 py-1 rounded">
                            {user.teacher_number || 'N/A'}
                          </span>
                        </td>
                      )}
                      {activeTab === 'students' && (
                        <td className="px-6 py-4 text-gray-600">
                          <span className="font-mono text-sm bg-green-100 text-green-800 px-2 py-1 rounded">
                            {user.student_number || 'N/A'}
                          </span>
                        </td>
                      )}
                      <td className="px-6 py-4 text-gray-600">{user.phone || 'N/A'}</td>
                      <td className="px-6 py-4">
                        <span className={`px-3 py-1 rounded-full text-xs font-semibold ${
                          user.is_active
                            ? 'bg-green-100 text-green-800'
                            : 'bg-red-100 text-red-800'
                        }`}>
                          {user.is_active ? 'Actif' : 'Inactif'}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex justify-center gap-2">
                          <button
                            onClick={() => openEditModal(user)}
                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                            title="Modifier"
                          >
                            <Edit2 size={18} />
                          </button>
                          <button
                            onClick={() => handleDelete(user)}
                            className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                            title="Supprimer"
                          >
                            <Trash2 size={18} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 px-6 py-4 flex justify-between items-center">
              <h2 className="text-2xl font-bold text-gray-900">
                {modalMode === 'create' ? '➕ Créer Utilisateur' : '✏️ Modifier Utilisateur'}
              </h2>
              <button
                onClick={closeModal}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6">
              {/* Basic Information */}
              <div className="mb-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                  📋 Informations de Base
                </h3>
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <div className="flex items-center justify-between mb-2">
                      <label className="block text-sm font-medium text-gray-700">
                        Email <span className="text-red-500">*</span>
                      </label>
                      <button
                        type="button"
                        onClick={generateCredentials}
                        className="px-3 py-1 bg-purple-600 text-white text-xs rounded-lg hover:bg-purple-700 transition-colors flex items-center gap-1"
                        title="Générer email et mot de passe"
                      >
                        <RefreshCw size={14} />
                        Générer Identifiants
                      </button>
                    </div>
                    <input
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                        errors.email ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                      }`}
                      placeholder="utilisateur@example.com"
                    />
                    {errors.email && <p className="text-red-500 text-xs mt-1">{errors.email}</p>}
                  </div>

                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Mot de passe {modalMode === 'create' && <span className="text-red-500">*</span>}
                      {modalMode === 'edit' && <span className="text-gray-500 text-xs">(laisser vide pour ne pas changer)</span>}
                    </label>
                    <div className="relative">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        value={formData.password}
                        onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                        className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                          errors.password ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                        }`}
                        placeholder="Min. 6 caractères"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute right-3 top-1/2 transform -translate-y-1/2 text-gray-400"
                      >
                        {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                      </button>
                    </div>
                    {errors.password && <p className="text-red-500 text-xs mt-1">{errors.password}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Prénom <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.first_name}
                      onChange={(e) => setFormData({ ...formData, first_name: e.target.value })}
                      className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                        errors.first_name ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                      }`}
                    />
                    {errors.first_name && <p className="text-red-500 text-xs mt-1">{errors.first_name}</p>}
                  </div>

                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Nom <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={formData.last_name}
                      onChange={(e) => setFormData({ ...formData, last_name: e.target.value })}
                      className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                        errors.last_name ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                      }`}
                    />
                    {errors.last_name && <p className="text-red-500 text-xs mt-1">{errors.last_name}</p>}
                  </div>

                  <div className="col-span-2">
                    <label className="block text-sm font-medium text-gray-700 mb-2">
                      Téléphone
                    </label>
                    <input
                      type="tel"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      placeholder="+216 XX XXX XXX"
                    />
                  </div>
                </div>
              </div>

              {/* Teacher-specific fields */}
              {formData.role_code === 'teacher' && (
                <div className="mb-6 bg-blue-50 p-4 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    👨‍🏫 Informations Enseignant
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Numéro Enseignant
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={formData.teacher_number}
                          onChange={(e) => setFormData({ ...formData, teacher_number: e.target.value })}
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                          placeholder="T-XXXX"
                        />
                        <button
                          type="button"
                          onClick={generateCode}
                          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
                          title="Générer"
                        >
                          <RefreshCw size={18} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Département <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formData.department_id}
                        onChange={(e) => setFormData({ ...formData, department_id: e.target.value })}
                        className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                          errors.department_id ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-blue-500'
                        }`}
                      >
                        <option value="">Sélectionner un département</option>
                        {departments.map(dept => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name} ({dept.code})
                          </option>
                        ))}
                      </select>
                      {errors.department_id && <p className="text-red-500 text-xs mt-1">{errors.department_id}</p>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Spécialisation
                      </label>
                      <input
                        type="text"
                        value={formData.specialization}
                        onChange={(e) => setFormData({ ...formData, specialization: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Ex: Réseaux, Intelligence Artificielle"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Date d'Embauche
                      </label>
                      <input
                        type="date"
                        value={formData.hire_date}
                        onChange={(e) => setFormData({ ...formData, hire_date: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Bureau
                      </label>
                      <input
                        type="text"
                        value={formData.office_location}
                        onChange={(e) => setFormData({ ...formData, office_location: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Ex: Bloc A - Bureau 201"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Heures de Bureau
                      </label>
                      <input
                        type="text"
                        value={formData.office_hours}
                        onChange={(e) => setFormData({ ...formData, office_hours: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        placeholder="Ex: Lun-Mer 10h-12h"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Student-specific fields */}
              {formData.role_code === 'student' && (
                <div className="mb-6 bg-green-50 p-4 rounded-lg">
                  <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
                    🎓 Informations Étudiant
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Numéro Étudiant
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={formData.student_number}
                          onChange={(e) => setFormData({ ...formData, student_number: e.target.value })}
                          className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                          placeholder="S-XXXX"
                        />
                        <button
                          type="button"
                          onClick={generateCode}
                          className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                          title="Générer"
                        >
                          <RefreshCw size={18} />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Programme <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formData.program_id}
                        onChange={(e) => setFormData({ ...formData, program_id: e.target.value })}
                        className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                          errors.program_id ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-green-500'
                        }`}
                      >
                        <option value="">Sélectionner un programme</option>
                        {programs.map(prog => (
                          <option key={prog.id} value={prog.id}>
                            {prog.name} ({prog.code})
                          </option>
                        ))}
                      </select>
                      {errors.program_id && <p className="text-red-500 text-xs mt-1">{errors.program_id}</p>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Niveau <span className="text-red-500">*</span>
                      </label>
                      <select
                        value={formData.level_id}
                        onChange={(e) => setFormData({ ...formData, level_id: e.target.value })}
                        className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                          errors.level_id ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-green-500'
                        }`}
                      >
                        <option value="">Sélectionner un niveau</option>
                        {levels.map(level => (
                          <option key={level.id} value={level.id}>
                            {level.name}
                          </option>
                        ))}
                      </select>
                      {errors.level_id && <p className="text-red-500 text-xs mt-1">{errors.level_id}</p>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Groupe
                      </label>
                      <select
                        value={formData.group_id}
                        onChange={(e) => setFormData({ ...formData, group_id: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                      >
                        <option value="">Sélectionner un groupe</option>
                        {groups.map(group => (
                          <option key={group.id} value={group.id}>
                            {group.name} ({group.code})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Date d'Inscription <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={formData.enrollment_date}
                        onChange={(e) => setFormData({ ...formData, enrollment_date: e.target.value })}
                        className={`w-full px-4 py-2 border rounded-lg focus:outline-none focus:ring-2 ${
                          errors.enrollment_date ? 'border-red-500 focus:ring-red-500' : 'border-gray-300 focus:ring-green-500'
                        }`}
                      />
                      {errors.enrollment_date && <p className="text-red-500 text-xs mt-1">{errors.enrollment_date}</p>}
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Date de Naissance
                      </label>
                      <input
                        type="date"
                        value={formData.date_of_birth}
                        onChange={(e) => setFormData({ ...formData, date_of_birth: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Lieu de Naissance
                      </label>
                      <input
                        type="text"
                        value={formData.place_of_birth}
                        onChange={(e) => setFormData({ ...formData, place_of_birth: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Nationalité
                      </label>
                      <input
                        type="text"
                        value={formData.nationality}
                        onChange={(e) => setFormData({ ...formData, nationality: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                        placeholder="Ex: Tunisienne"
                      />
                    </div>

                    <div className="col-span-2">
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Adresse
                      </label>
                      <textarea
                        value={formData.address}
                        onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                        rows="2"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Contact d'Urgence
                      </label>
                      <input
                        type="text"
                        value={formData.emergency_contact}
                        onChange={(e) => setFormData({ ...formData, emergency_contact: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                        placeholder="Nom du contact"
                      />
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-gray-700 mb-2">
                        Téléphone d'Urgence
                      </label>
                      <input
                        type="tel"
                        value={formData.emergency_phone}
                        onChange={(e) => setFormData({ ...formData, emergency_phone: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-green-500"
                        placeholder="+216 XX XXX XXX"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Submit Buttons */}
              <div className="flex justify-end gap-4 pt-6 border-t border-gray-200">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {loading ? 'Enregistrement...' : modalMode === 'create' ? 'Créer' : 'Mettre à jour'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default Users;
