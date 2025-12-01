import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Plus, AlertCircle, RefreshCw, CheckCircle, XCircle, Search, ChevronLeft, ChevronRight, Edit2, Trash2, X, Users, Filter, UserPlus } from 'lucide-react';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ErrorBoundary from '../components/ErrorBoundary';
import StudentAssignment from '../components/StudentAssignment';
import { groupeService, specialiteService } from '../services/referentielService';
import { useAuth } from '../context/AuthProvider';
import { checkServiceHealth, getServiceStatusDisplay } from '../services/healthService';

const Groupes = () => {
  const { user } = useAuth();
  const [groupes, setGroupes] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [levels, setLevels] = useState([]);
  const [modalLevels, setModalLevels] = useState([]);
  const [modalProgramId, setModalProgramId] = useState('');
  const [isTroncCommun, setIsTroncCommun] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingGroupe, setEditingGroupe] = useState(null);
  const [isStudentModalOpen, setIsStudentModalOpen] = useState(false);
  const [selectedGroupForStudents, setSelectedGroupForStudents] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [serviceHealth, setServiceHealth] = useState(null);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [programFilter, setProgramFilter] = useState('all');
  const [levelFilter, setLevelFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const abortControllerRef = useRef(null);
  const toastIdRef = useRef(null);
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm();
  const levelIdRegister = register('levelId', { required: 'Le niveau est requis' });
  const levelIdValue = watch('levelId');
  
  const userRoles = user?.roles ? user.roles.map(r => r.code || r) : [];
  const canManage = userRoles.includes('admin') || userRoles.includes('staff');

  const fetchGroupes = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setError(null);

    try {
      const response = await groupeService.getAll({
        page,
        pageSize,
        search: searchTerm,
        programId: programFilter !== 'all' ? programFilter : undefined,
        levelId: levelFilter !== 'all' ? levelFilter : undefined
      });

      setGroupes(response.data || []);
      const totalHeader = response.headers?.['x-total-count'];
      const parsedTotal = Number(totalHeader);
      setTotalCount(Number.isFinite(parsedTotal) ? parsedTotal : response.data?.length || 0);
      setLastUpdated(new Date());
      setError(null);
    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'CanceledError') {
        return;
      }

      console.error('Error loading groupes:', error);

      if (error.errorType !== 'service' && !toastIdRef.current) {
        toastIdRef.current = toast.error('Erreur lors du chargement des groupes', {
          id: 'groupes-error'
        });
        setTimeout(() => { toastIdRef.current = null; }, 5000);
      }

      let errorMessage = 'Erreur lors du chargement des groupes';
      if (error.response?.data?.errorType === 'connection' || error.code === 'ECONNREFUSED') {
        errorMessage = "Le service Groupes n'est pas démarré. Veuillez démarrer le service sur le port 5004.";
      } else if (error.response?.data?.errorType === 'database' || error.response?.data?.message?.includes('Database')) {
        errorMessage = 'Erreur de connexion à la base de données. Vérifiez la configuration de la base de données.';
      } else if (error.response?.data?.message) {
        errorMessage = error.response.data.message;
      } else if (error.message) {
        errorMessage = error.message;
      }

      setError(errorMessage);
    } finally {
      setIsLoading(false);
      abortControllerRef.current = null;
    }
  }, [page, pageSize, searchTerm, programFilter, levelFilter]);

  const fetchPrograms = useCallback(async () => {
    try {
      const response = await specialiteService.getAll({ pageSize: 1000 });
      setPrograms(response.data || []);
    } catch (error) {
      console.error('Error loading programs:', error);
      if (programs.length === 0) {
        setPrograms([]);
      }
    }
  }, [programs.length]);

  const fetchLevels = useCallback(async (programId) => {
    if (!programId || programId === 'all') {
      setLevels([]);
      return [];
    }
    try {
      const response = await groupeService.getLevelsByProgram(programId);
      const data = response.data || [];
      setLevels(data);
      return data;
    } catch (error) {
      console.error('Error loading levels:', error);
      setLevels([]);
      return [];
    }
  }, []);

  const fetchModalLevels = useCallback(async (programId) => {
    if (!programId) {
      setModalLevels([]);
      return;
    }
    try {
      const response = await groupeService.getLevelsByProgram(programId);
      setModalLevels(response.data || []);
    } catch (error) {
      console.error('Error loading modal levels:', error);
      setModalLevels([]);
    }
  }, []);

  const checkHealth = async () => {
    try {
      const health = await checkServiceHealth('groupes');
      setServiceHealth(health);
    } catch (err) {
      setServiceHealth({ healthy: false, status: 'ERROR' });
    }
  };

  useEffect(() => {
    checkHealth();
    const interval = setInterval(checkHealth, 30000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    const timeout = setTimeout(() => {
      setPage(1);
      setSearchTerm(searchInput.trim());
    }, 400);

    return () => clearTimeout(timeout);
  }, [searchInput]);

  useEffect(() => {
    fetchGroupes();
    fetchPrograms();

    // Auto-refresh every 30 seconds for real-time updates
    const refreshInterval = setInterval(() => {
      setIsRefreshing(true);
      Promise.all([fetchGroupes(), fetchPrograms()]).finally(() => {
        setTimeout(() => setIsRefreshing(false), 500);
      });
    }, 30000);

    return () => {
      clearInterval(refreshInterval);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchGroupes, fetchPrograms]);

  // Manual refresh function
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchGroupes(), fetchPrograms()]);
    setTimeout(() => setIsRefreshing(false), 500);
    toast.success('Données actualisées');
  };

  const handleGenerateCode = async () => {
    if (!modalProgramId) {
      toast.error('Veuillez sélectionner une spécialité d\'abord');
      return;
    }
    
    const levelId = watch('levelId');
    if (!levelId) {
      toast.error('Veuillez sélectionner un niveau d\'abord');
      return;
    }

    setIsGeneratingCode(true);
    try {
      const response = await groupeService.generateCode({ 
        programId: modalProgramId, 
        levelId 
      });
      if (response.data?.code) {
        setValue('code', response.data.code);
        if (response.data?.message) {
          toast.success(response.data.message);
        } else {
          toast.success(`Code généré: ${response.data.code}`);
        }
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de la génération du code');
    } finally {
      setIsGeneratingCode(false);
    }
  };

  useEffect(() => {
    fetchLevels(programFilter).then((data) => {
      if (data.length === 0) {
        setLevelFilter('all');
      } else if (levelFilter !== 'all' && !data.find((level) => level.id === levelFilter)) {
        setLevelFilter('all');
      }
    });
  }, [programFilter, fetchLevels]);

  const handleOpenModal = (programId = '', levelId = '') => {
    setModalProgramId(programId || '');
    if (programId) {
      fetchModalLevels(programId);
    } else {
      setModalLevels([]);
    }
    setValue('levelId', levelId || '');
    setIsModalOpen(true);
  };

  const onSubmit = async (data) => {
    try {
      const payload = { 
        ...data,
        specialtyId: modalProgramId  // Add specialtyId for backend to map simple level values
      };
      if (!modalProgramId) {
        toast.error('Veuillez sélectionner une spécialité.');
        return;
      }

      if (!payload.levelId) {
        toast.error('Veuillez sélectionner un niveau.');
        return;
      }

      if (editingGroupe) {
        await groupeService.update(editingGroupe.id, payload);
        toast.success('Groupe modifié avec succès');
      } else {
        await groupeService.create(payload);
        toast.success('Groupe créé avec succès');
      }
      closeModal();
      fetchGroupes();
    } catch (error) {
      console.error('Create/Update error:', error);
      
      // Handle duplicate group code error
      if (error.response?.status === 409 && 
          (error.response?.data?.message?.includes('code de groupe existe') ||
           error.response?.data?.message?.includes('duplicate'))) {
        toast.error(
          'Ce code de groupe existe déjà pour cette spécialité. Veuillez choisir un autre code.',
          { duration: 4000 }
        );
      }
      // Handle other errors
      else {
        toast.error(
          error.response?.data?.message || 
          'Une erreur est survenue lors de ' + (editingGroupe ? 'la modification' : 'la création') + ' du groupe',
          { duration: 4000 }
        );
      }
    }
  };

  const handleEdit = async (groupe) => {
    setEditingGroupe(groupe);
    reset({ 
      code: groupe.code, 
      name: groupe.name, 
      levelId: groupe.level_id,
      academicYear: groupe.academic_year || '',
      semester: groupe.semester || '',
      maxStudents: groupe.max_students || 30
    });
    handleOpenModal(groupe.program_id || '', groupe.level_id || '');
  };

  const handleDelete = async (groupe) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer ce groupe ?')) {
      try {
        await groupeService.delete(groupe.id);
        toast.success('Groupe supprimé avec succès');
        fetchGroupes();
      } catch (error) {
        console.error('Delete error:', error);
        
        // Handle conflict errors (students assigned to group)
        if (error.response?.status === 409) {
          const message = error.response?.data?.message;
          
          // Students assigned to group
          if (message?.includes('étudiants y sont assignés') || 
              message?.includes('students')) {
            toast.error(
              'Impossible de supprimer ce groupe : des étudiants y sont assignés. ' +
              'Veuillez d\'abord retirer tous les étudiants du groupe.',
              { duration: 5000 }
            );
          }
          // Duplicate group code (shouldn't happen on delete but for consistency)
          else if (message?.includes('code de groupe existe') || 
                   message?.includes('duplicate')) {
            toast.error(
              message || 'Ce code de groupe existe déjà pour cette spécialité.',
              { duration: 4000 }
            );
          }
          // Generic conflict
          else {
            toast.error(
              message || 'Ce groupe ne peut pas être supprimé en raison de dépendances existantes.',
              { duration: 4000 }
            );
          }
        }
        // Handle foreign key constraints
        else if (error.response?.status === 1451 || 
                 error.response?.data?.code === 'ER_ROW_IS_REFERENCED_2' ||
                 error.response?.data?.message?.includes('foreign key')) {
          toast.error(
            'Impossible de supprimer ce groupe : il est référencé par d\'autres enregistrements.',
            { duration: 4000 }
          );
        }
        // Handle generic errors
        else {
          toast.error(
            error.response?.data?.message || 
            'Erreur lors de la suppression du groupe',
            { duration: 4000 }
          );
        }
      }
    }
  };

  const handleManageStudents = (groupe) => {
    setSelectedGroupForStudents(groupe);
    setIsStudentModalOpen(true);
  };

  const closeStudentModal = () => {
    setIsStudentModalOpen(false);
    setSelectedGroupForStudents(null);
  };

  const handleCreate = () => {
    setEditingGroupe(null);
    reset({ code: '', name: '', levelId: '' });
    handleOpenModal();
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingGroupe(null);
    setModalProgramId('');
    setModalLevels([]);
    reset({ code: '', name: '', levelId: '' });
  };

  const columns = [
    {
      accessorKey: 'code',
      header: 'Code',
    },
    {
      accessorKey: 'name',
      header: 'Nom du groupe',
    },
    {
      accessorKey: 'program_name',
      header: 'Spécialité',
      cell: ({ row }) => `${row.original.program_code || ''} ${row.original.program_name || ''}`.trim(),
    },
    {
      accessorKey: 'level_name',
      header: 'Niveau',
      cell: ({ row }) => row.original.level_name || row.original.level_ordinal || '—',
    },
    {
      accessorKey: 'department_name',
      header: 'Département',
    },
    {
      accessorKey: 'created_at',
      header: 'Date de création',
      cell: ({ row }) => new Date(row.original.created_at).toLocaleDateString('fr-FR'),
    },
    {
      accessorKey: 'updated_at',
      header: 'Dernière mise à jour',
      cell: ({ row }) => new Date(row.original.updated_at).toLocaleDateString('fr-FR'),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const canGoPrev = page > 1;
  const canGoNext = page < totalPages;

  return (
    <ErrorBoundary message="Une erreur est survenue lors du chargement des groupes.">
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50/30 to-cyan-50/30">
        {/* Page Header */}
        <div className="bg-white border-b border-gray-200 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-xl flex items-center justify-center shadow-lg">
                    <Users className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold text-gray-900">Groupes</h1>
                    <p className="text-sm text-gray-500 mt-0.5">Gestion du référentiel</p>
                  </div>
                </div>
              </div>
              {canManage && (
                <button
                  onClick={handleCreate}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] hover:from-[#004780] hover:to-[#009AB8] text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
                >
                  <Plus className="w-5 h-5" />
                  Ajouter un groupe
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Utility Bar */}
          <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-4 mb-6">
            {/* Search and Filter Row */}
            <div className="flex flex-col md:flex-row md:items-center gap-3 flex-1">
              {/* Search Input */}
              <div className="relative flex-1 min-w-[200px] max-w-md">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Rechercher un code ou un nom…"
                  className="w-full pl-12 pr-10 py-3 bg-white border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-700 placeholder-gray-400"
                />
                {searchInput && (
                  <button
                    onClick={() => setSearchInput('')}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 hover:bg-gray-100 rounded-full transition-colors"
                  >
                    <X className="w-4 h-4 text-gray-400" />
                  </button>
                )}
              </div>

              {/* Program Filter */}
              <div className="relative w-full md:w-80">
                <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
                <select
                  value={programFilter}
                  onChange={(e) => {
                    setProgramFilter(e.target.value);
                    setLevelFilter('all');
                    setPage(1);
                  }}
                  className="w-full pl-12 pr-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-700 font-medium appearance-none cursor-pointer"
                >
                  <option value="all">Toutes les spécialités</option>
                  {programs.map((program) => (
                    <option key={program.id} value={program.id}>
                      {program.code} - {program.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Level Filter */}
              <div className="relative w-full md:w-64">
                <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
                <select
                  value={levelFilter}
                  onChange={(e) => {
                    setLevelFilter(e.target.value);
                    setPage(1);
                  }}
                  disabled={programFilter === 'all'}
                  className="w-full pl-12 pr-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-700 font-medium appearance-none cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <option value="all">Tous les niveaux</option>
                  {levels.map((level) => (
                    <option key={level.id} value={level.id}>
                      {level.name || `Niveau ${level.ordinal ?? ''}`}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Refresh Button & Last Updated */}
            <div className="flex items-center gap-3">
              <button
                onClick={handleManualRefresh}
                disabled={isRefreshing}
                className="inline-flex items-center gap-2 px-4 py-3 bg-white border-2 border-gray-200 hover:border-[#005B9A] hover:bg-gray-50 text-gray-700 font-medium rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                title="Actualiser les données"
              >
                <RefreshCw className={`w-5 h-5 ${isRefreshing ? 'animate-spin text-[#005B9A]' : ''}`} />
                <span className="hidden sm:inline">Actualiser</span>
              </button>
              {lastUpdated && (
                <div className="hidden md:flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs text-gray-500">
                  <span>Mis à jour:</span>
                  <span className="font-medium text-gray-700">
                    {lastUpdated.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                </div>
              )}
            </div>

            {/* Results Per Page */}
            <div className="flex items-center gap-3">
              <span className="text-sm text-gray-600 whitespace-nowrap">Résultats par page :</span>
              <select
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
                className="px-4 py-2.5 bg-white border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-700 font-medium"
              >
                {[10, 25, 50].map((size) => (
                  <option key={size} value={size}>{size}</option>
                ))}
              </select>
              <span className="text-sm text-gray-500 whitespace-nowrap">
                {totalCount} résultat{totalCount > 1 ? 's' : ''}
              </span>
            </div>
          </div>

          {/* Service Status Banner */}
          {serviceHealth && !serviceHealth.healthy && (
            <div className="mb-6 bg-red-50 border-2 border-red-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-start justify-between">
                <div className="flex items-start gap-3">
                  <div className="mt-0.5">
                    <XCircle className="w-6 h-6 text-red-600" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-sm font-semibold text-red-900">Statut : Offline</span>
                      <span className="px-2 py-0.5 bg-red-100 text-red-700 text-xs font-medium rounded-full">
                        Service Groupes
                      </span>
                    </div>
                    <p className="text-sm text-red-700">
                      Le service n'est pas accessible. Veuillez vérifier que le service est démarré.
                    </p>
                  </div>
                </div>
                <button
                  onClick={checkHealth}
                  className="px-4 py-2 border-2 border-red-300 text-red-700 hover:bg-red-100 rounded-xl font-medium transition-all duration-200 flex items-center gap-2"
                >
                  <RefreshCw className="w-4 h-4" />
                  Vérifier
                </button>
              </div>
            </div>
          )}

          {serviceHealth && serviceHealth.healthy && (
            <div className="mb-6 bg-green-50 border-2 border-green-200 rounded-2xl p-4 shadow-sm">
              <div className="flex items-center gap-3">
                <CheckCircle className="w-6 h-6 text-green-600" />
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-green-900">Statut : Online</span>
                  <span className="px-2 py-0.5 bg-green-100 text-green-700 text-xs font-medium rounded-full">
                    Service Groupes
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Error Banner */}
          {error && (
            <div className="mb-6 bg-yellow-50 border-2 border-yellow-300 rounded-2xl p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <AlertCircle className="w-6 h-6 text-yellow-600 mt-0.5 flex-shrink-0" />
                <div className="flex-1">
                  <p className="text-yellow-900 font-semibold mb-2">{error}</p>
                  {error.includes('n\'est pas démarré') && (
                    <div className="mt-3 p-3 bg-yellow-100/50 rounded-xl">
                      <p className="text-sm font-semibold text-yellow-900 mb-2">Solution :</p>
                      <ul className="text-sm text-yellow-800 space-y-1.5">
                        <li className="flex items-start gap-2">
                          <span className="text-yellow-600 mt-0.5">•</span>
                          <span>Exécutez le script <code className="px-2 py-0.5 bg-yellow-200 text-yellow-900 rounded font-mono text-xs">start-all-services.ps1</code> dans le dossier microservices</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-yellow-600 mt-0.5">•</span>
                          <span>Ou démarrez manuellement : <code className="px-2 py-0.5 bg-yellow-200 text-yellow-900 rounded font-mono text-xs">cd microservices/service-groupes && npm start</code></span>
                        </li>
                      </ul>
                    </div>
                  )}
                  {error.includes('base de données') && (
                    <div className="mt-3 p-3 bg-yellow-100/50 rounded-xl">
                      <p className="text-sm font-semibold text-yellow-900 mb-2">Solution :</p>
                      <ul className="text-sm text-yellow-800 space-y-1.5">
                        <li className="flex items-start gap-2">
                          <span className="text-yellow-600 mt-0.5">•</span>
                          <span>Vérifiez que MySQL est démarré</span>
                        </li>
                        <li className="flex items-start gap-2">
                          <span className="text-yellow-600 mt-0.5">•</span>
                          <span>Vérifiez les variables d'environnement dans le fichier .env</span>
                        </li>
                      </ul>
                    </div>
                  )}
                  <button
                    onClick={fetchGroupes}
                    className="mt-4 px-5 py-2.5 bg-yellow-600 hover:bg-yellow-700 text-white rounded-xl font-semibold transition-all duration-200 flex items-center gap-2 shadow-md hover:shadow-lg"
                  >
                    <RefreshCw className="w-4 h-4" />
                    Réessayer
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Data Table Card */}
          <div className="bg-white rounded-2xl shadow-lg border border-gray-200 overflow-hidden">
            {isLoading && groupes.length === 0 ? (
              <div className="p-12">
                {/* Loading Skeletons */}
                <div className="space-y-4">
                  {[1, 2, 3, 4, 5].map((i) => (
                    <div key={i} className="animate-pulse flex items-center gap-4 p-4 bg-gray-50 rounded-xl">
                      <div className="h-12 w-12 bg-gray-200 rounded-lg"></div>
                      <div className="flex-1 space-y-2">
                        <div className="h-4 bg-gray-200 rounded w-1/4"></div>
                        <div className="h-3 bg-gray-200 rounded w-2/3"></div>
                      </div>
                      <div className="h-8 w-24 bg-gray-200 rounded-lg"></div>
                    </div>
                  ))}
                </div>
              </div>
            ) : groupes.length === 0 ? (
              /* Empty State */
              <div className="p-16 text-center">
                <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-2xl mb-6">
                  <Users className="w-10 h-10 text-gray-400" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">Aucun groupe</h3>
                <p className="text-gray-500 mb-6 max-w-md mx-auto">
                  {searchTerm || programFilter !== 'all' || levelFilter !== 'all'
                    ? "Aucun résultat ne correspond à vos critères de recherche. Essayez de modifier vos filtres."
                    : "Commencez par créer votre premier groupe pour organiser vos étudiants."
                  }
                </p>
                {canManage && !searchTerm && programFilter === 'all' && levelFilter === 'all' && (
                  <button
                    onClick={handleCreate}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] hover:from-[#004780] hover:to-[#009AB8] text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <Plus className="w-5 h-5" />
                    Créer un groupe
                  </button>
                )}
              </div>
            ) : (
              /* Data Table */
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="bg-gradient-to-r from-gray-50 to-gray-100 border-b-2 border-gray-200">
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Code
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Nom du groupe
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Spécialité
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Niveau
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Date de création
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Dernière mise à jour
                      </th>
                      {canManage && (
                        <th className="px-6 py-4 text-right text-xs font-bold text-gray-700 uppercase tracking-wider">
                          Actions
                        </th>
                      )}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-200">
                    {groupes.map((groupe, index) => (
                      <tr 
                        key={groupe.id}
                        className={`${
                          index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                        } hover:bg-blue-50/50 transition-all duration-150 animate-fade-in`}
                        style={{ animationDelay: `${index * 30}ms` }}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-md">
                              {groupe.code}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm font-semibold text-gray-900">{groupe.name}</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">
                            {groupe.program_name}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-3 py-1 bg-indigo-100 text-indigo-800 text-xs font-bold rounded-full">
                            {groupe.level_name || `Niveau ${groupe.level_ordinal ?? ''}`}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-600">
                            {new Date(groupe.created_at).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-600">
                            {new Date(groupe.updated_at).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </div>
                        </td>
                        {canManage && (
                          <td className="px-6 py-4 whitespace-nowrap text-right">
                            <div className="flex items-center justify-end gap-2">
                              <button
                                onClick={() => handleManageStudents(groupe)}
                                className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-all duration-150 group relative"
                                aria-label="Gérer les étudiants"
                              >
                                <UserPlus className="w-4 h-4" />
                                <span className="absolute bottom-full right-0 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                  Gérer les étudiants
                                </span>
                              </button>
                              <button
                                onClick={() => handleEdit(groupe)}
                                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all duration-150 group relative"
                                aria-label="Modifier"
                              >
                                <Edit2 className="w-4 h-4" />
                                <span className="absolute bottom-full right-0 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                  Modifier
                                </span>
                              </button>
                              <button
                                onClick={() => handleDelete(groupe)}
                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-all duration-150 group relative"
                                aria-label="Supprimer"
                              >
                                <Trash2 className="w-4 h-4" />
                                <span className="absolute bottom-full right-0 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                  Supprimer
                                </span>
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination */}
          {groupes.length > 0 && (
            <div className="mt-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-sm text-gray-600 font-medium">
                Page <span className="text-gray-900 font-semibold">{page}</span> sur <span className="text-gray-900 font-semibold">{totalPages}</span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => canGoPrev && setPage((prev) => prev - 1)}
                  disabled={!canGoPrev}
                  className="px-5 py-2.5 bg-white border-2 border-gray-200 text-gray-700 font-medium rounded-xl hover:bg-gray-50 hover:border-gray-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-gray-200 transition-all duration-150 flex items-center gap-2"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Précédent
                </button>
                <button
                  onClick={() => canGoNext && setPage((prev) => prev + 1)}
                  disabled={!canGoNext}
                  className="px-5 py-2.5 bg-white border-2 border-gray-200 text-gray-700 font-medium rounded-xl hover:bg-gray-50 hover:border-gray-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:border-gray-200 transition-all duration-150 flex items-center gap-2"
                >
                  Suivant
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={isModalOpen}
        onClose={closeModal}
        title={editingGroupe ? 'Modifier le groupe' : 'Nouveau groupe'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Spécialité
            </label>
            <select
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              value={modalProgramId || ''}
              onChange={(e) => {
                const programId = e.target.value;
                setModalProgramId(programId);
                setModalLevels([]);
                setValue('levelId', '');
                
                // Check if selected program is Tronc Commun
                const selectedProgram = programs.find(p => p.id === programId);
                const isTroncCommunProgram = selectedProgram && (
                  selectedProgram.name?.toLowerCase().includes('tronc commun') || 
                  selectedProgram.code?.includes('TC-')
                );
                setIsTroncCommun(isTroncCommunProgram);
                
                if (programId) {
                  fetchModalLevels(programId).then(() => {
                    if (editingGroupe && editingGroupe.level_id) {
                      setValue('levelId', editingGroupe.level_id);
                    } else if (isTroncCommunProgram) {
                      // Auto-select and lock niveau 1 for Tronc Commun
                      setValue('levelId', '1');
                    }
                  });
                }
              }}
            >
              <option value="">Sélectionner une spécialité</option>
              {programs.map((program) => (
                <option key={program.id} value={program.id}>
                  {program.code} - {program.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Niveau {isTroncCommun && <span className="text-blue-600 text-xs">(Tronc Commun est toujours niveau 1)</span>}
            </label>
            <select
              {...levelIdRegister}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900 disabled:opacity-50 disabled:cursor-not-allowed"
              value={levelIdValue}
              onChange={(e) => {
                levelIdRegister.onChange(e);
              }}
              disabled={!modalProgramId || isTroncCommun}
            >
              <option value="">Sélectionner un niveau</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3ème</option>
              <option value="M1">Master 1</option>
              <option value="M2">Master 2</option>
            </select>
            {errors.levelId && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.levelId.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Code du groupe
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                {...register('code', { required: 'Le code est requis' })}
                className="flex-1 px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: DSI-L2-A"
              />
              <button
                type="button"
                onClick={handleGenerateCode}
                disabled={isGeneratingCode || !modalProgramId || !levelIdValue}
                className="px-4 py-3 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white font-semibold rounded-xl shadow-md hover:shadow-lg transform hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center gap-2 whitespace-nowrap"
              >
                <RefreshCw className={`w-4 h-4 ${isGeneratingCode ? 'animate-spin' : ''}`} />
                Générer
              </button>
            </div>
            {errors.code && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.code.message}
              </p>
            )}
            <p className="text-xs text-gray-500 mt-1.5">
              Format: CODE_PROG-LX-SECTION (ex: DSI-L2-A)
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Nom du groupe
            </label>
            <input
              type="text"
              {...register('name', { required: 'Le nom est requis' })}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              placeholder="Ex: Groupe A - DSI Niveau 2"
            />
            {errors.name && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.name.message}
              </p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Année académique
              </label>
              <input
                type="text"
                {...register('academicYear', {
                  required: 'L\'année académique est requise',
                  pattern: {
                    value: /^\d{4}-\d{4}$/,
                    message: 'Format requis: 2024-2025'
                  }
                })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="2024-2025"
              />
              {errors.academicYear && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.academicYear.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Semestre
              </label>
              <select
                {...register('semester', { 
                  required: 'Le semestre est requis',
                  valueAsNumber: true,
                  validate: (value) => (value === 1 || value === 2) || 'Le semestre doit être 1 ou 2'
                })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              >
                <option value="">Sélectionner</option>
                <option value="1">Semestre 1</option>
                <option value="2">Semestre 2</option>
              </select>
              {errors.semester && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.semester.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Capacité maximale d'étudiants
            </label>
            <input
              type="number"
              {...register('maxStudents', { 
                required: 'La capacité maximale est requise',
                valueAsNumber: true,
                min: { value: 1, message: 'La capacité doit être au moins 1' },
                max: { value: 100, message: 'La capacité ne peut pas dépasser 100' }
              })}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              placeholder="Ex: 30"
              min="1"
              max="100"
              defaultValue="30"
            />
            {errors.maxStudents && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.maxStudents.message}
              </p>
            )}
            <p className="text-xs text-gray-500 mt-1.5">
              Nombre maximum d'étudiants dans ce groupe
            </p>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <button 
              type="button" 
              onClick={closeModal} 
              className="px-6 py-3 bg-white border-2 border-gray-300 text-gray-700 font-semibold rounded-xl hover:bg-gray-50 transition-all duration-150"
            >
              Annuler
            </button>
            <button 
              type="submit" 
              className="px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] hover:from-[#004780] hover:to-[#009AB8] text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
            >
              {editingGroupe ? 'Modifier' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Student Assignment Modal */}
      <Modal 
        isOpen={isStudentModalOpen} 
        onClose={closeStudentModal}
        title=""
        size="xl"
      >
        {selectedGroupForStudents && (
          <StudentAssignment
            groupId={selectedGroupForStudents.id}
            groupName={selectedGroupForStudents.name}
            specialtyId={selectedGroupForStudents.program_id}
            levelId={selectedGroupForStudents.level_id}
            departmentId={selectedGroupForStudents.department_id}
            programCode={selectedGroupForStudents.program_code}
            onClose={closeStudentModal}
          />
        )}
      </Modal>
    </ErrorBoundary>
  );
};

export default Groupes;