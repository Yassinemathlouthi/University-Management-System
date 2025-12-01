import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Plus, AlertCircle, RefreshCw, CheckCircle, XCircle, Search, ChevronLeft, ChevronRight, Edit2, Trash2, X, BookMarked, Filter } from 'lucide-react';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ErrorBoundary from '../components/ErrorBoundary';
import { matiereService, departementService } from '../services/referentielService';
import { useAuth } from '../context/AuthProvider';
import { checkServiceHealth, getServiceStatusDisplay } from '../services/healthService';

const Matieres = () => {
  const { user } = useAuth();
  const [matieres, setMatieres] = useState([]);
  const [departements, setDepartements] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingMatiere, setEditingMatiere] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [serviceHealth, setServiceHealth] = useState(null);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [totalCount, setTotalCount] = useState(0);
  const [lastUpdated, setLastUpdated] = useState(null);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isGeneratingCode, setIsGeneratingCode] = useState(false);
  const abortControllerRef = useRef(null);
  const toastIdRef = useRef(null);
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm();
  
  const matiereName = watch('name');
  const selectedDepartmentId = watch('departmentId');
  
  const userRoles = user?.roles ? user.roles.map(r => r.code || r) : [];
  const canManage = userRoles.includes('admin') || userRoles.includes('staff');

  const fetchMatieres = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setError(null);

    try {
      const response = await matiereService.getAll({
        page,
        pageSize,
        search: searchTerm,
        departmentId: departmentFilter !== 'all' ? departmentFilter : undefined
      });

      setMatieres(response.data || []);
      const totalHeader = response.headers?.['x-total-count'];
      const parsedTotal = Number(totalHeader);
      setTotalCount(Number.isFinite(parsedTotal) ? parsedTotal : response.data?.length || 0);
      setLastUpdated(new Date());
      setError(null);
    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'CanceledError') {
        return;
      }

      console.error('Error loading matieres:', error);

      if (error.errorType !== 'service' && !toastIdRef.current) {
        toastIdRef.current = toast.error('Erreur lors du chargement des mati�res', {
          id: 'matieres-error'
        });
        setTimeout(() => { toastIdRef.current = null; }, 5000);
      }

      let errorMessage = 'Erreur lors du chargement des mati�res';
      if (error.response?.data?.errorType === 'connection' || error.code === 'ECONNREFUSED') {
        errorMessage = "Le service Mati�res n'est pas d�marr�. Veuillez d�marrer le service sur le port 5003.";
      } else if (error.response?.data?.errorType === 'database' || error.response?.data?.message?.includes('Database')) {
        errorMessage = 'Erreur de connexion � la base de donn�es. V�rifiez la configuration de la base de donn�es.';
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
  }, [page, pageSize, searchTerm, departmentFilter]);

  const fetchDepartements = useCallback(async () => {
    try {
      const response = await departementService.getAll({ pageSize: 1000 });
      setDepartements(response.data || []);
    } catch (error) {
      console.error('Error loading departments:', error);
      if (departements.length === 0) {
        setDepartements([]);
      }
    }
  }, [departements.length]);

  const checkHealth = async () => {
    try {
      const health = await checkServiceHealth('matieres');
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
    fetchMatieres();
    fetchDepartements();

    // Auto-refresh every 30 seconds for real-time updates
    const refreshInterval = setInterval(() => {
      setIsRefreshing(true);
      Promise.all([fetchMatieres(), fetchDepartements()]).finally(() => {
        setTimeout(() => setIsRefreshing(false), 500);
      });
    }, 30000);

    return () => {
      clearInterval(refreshInterval);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchMatieres, fetchDepartements]);

  // Manual refresh function
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchMatieres(), fetchDepartements()]);
    setTimeout(() => setIsRefreshing(false), 500);
    toast.success('Données actualisées');
  };

  // Generate code from matiere name
  const handleGenerateCode = async () => {
    const name = watch('name');
    const departmentId = watch('departmentId');
    
    if (!name || name.trim().length === 0) {
      toast.error('Veuillez saisir le nom de la matière d\'abord');
      return;
    }
    
    if (!departmentId) {
      toast.error('Veuillez sélectionner un département d\'abord');
      return;
    }

    setIsGeneratingCode(true);
    try {
      const response = await matiereService.generateCode({ name: name.trim(), departmentId });
      if (response.data?.code) {
        setValue('code', response.data.code);
        toast.success(`Code généré: ${response.data.code}`);
      }
    } catch (error) {
      console.error('Error generating code:', error);
      toast.error(error.response?.data?.message || 'Erreur lors de la génération du code');
    } finally {
      setIsGeneratingCode(false);
    }
  };

  const onSubmit = async (data) => {
    try {
      if (editingMatiere) {
        await matiereService.update(editingMatiere.id, data);
        toast.success('Mati�re modifi�e avec succ�s');
      } else {
        await matiereService.create(data);
        toast.success('Mati�re cr��e avec succ�s');
      }
      closeModal();
      fetchMatieres();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Une erreur est survenue');
    }
  };

  const handleEdit = (matiere) => {
    setEditingMatiere(matiere);
    setValue('departmentId', matiere.department_id);
    setValue('code', matiere.code);
    setValue('name', matiere.name);
    setValue('credits', matiere.credits);
    setIsModalOpen(true);
  };

  const handleDelete = async (matiere) => {
    if (window.confirm('�tes-vous s�r de vouloir supprimer cette mati�re ?')) {
      try {
        await matiereService.delete(matiere.id);
        toast.success('Mati�re supprim�e avec succ�s');
        fetchMatieres();
      } catch (error) {
        toast.error(error.response?.data?.message || 'Erreur lors de la suppression');
      }
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingMatiere(null);
    reset();
  };

  const columns = [
    {
      accessorKey: 'code',
      header: 'Code',
    },
    {
      accessorKey: 'name',
      header: 'Nom de la mati�re',
    },
    {
      accessorKey: 'credits',
      header: 'Cr�dits',
    },
    {
      accessorKey: 'department_name',
      header: 'D�partement',
    },
    {
      accessorKey: 'created_at',
      header: 'Date de cr�ation',
      cell: ({ row }) => new Date(row.original.created_at).toLocaleDateString('fr-FR'),
    },
    {
      accessorKey: 'updated_at',
      header: 'Derni�re mise � jour',
      cell: ({ row }) => new Date(row.original.updated_at).toLocaleDateString('fr-FR'),
    },
  ];

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize));
  const canGoPrev = page > 1;
  const canGoNext = page < totalPages;

  return (
    <ErrorBoundary message="Une erreur est survenue lors du chargement des matières.">
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50/30 to-cyan-50/30">
        {/* Page Header */}
        <div className="bg-white border-b border-gray-200 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-xl flex items-center justify-center shadow-lg">
                    <BookMarked className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold text-gray-900">Matières</h1>
                    <p className="text-sm text-gray-500 mt-0.5">Gestion du référentiel</p>
                  </div>
                </div>
              </div>
              {canManage && (
                <button
                  onClick={() => setIsModalOpen(true)}
                  className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] hover:from-[#004780] hover:to-[#009AB8] text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
                >
                  <Plus className="w-5 h-5" />
                  Ajouter une matière
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          {/* Utility Bar */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 mb-6">
            {/* Search and Filter Row */}
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
              {/* Search Input */}
              <div className="relative flex-1 max-w-md">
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

              {/* Department Filter */}
              <div className="relative w-full sm:w-80">
                <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" />
                <select
                  value={departmentFilter}
                  onChange={(e) => {
                    setDepartmentFilter(e.target.value);
                    setPage(1);
                  }}
                  className="w-full pl-12 pr-4 py-3 bg-white border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-700 font-medium appearance-none cursor-pointer"
                >
                  <option value="all">Tous les départements</option>
                  {departements.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.code} - {dept.name}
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
                        Service Matières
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
                    Service Matières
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
                          <span>Ou démarrez manuellement : <code className="px-2 py-0.5 bg-yellow-200 text-yellow-900 rounded font-mono text-xs">cd microservices/service-matieres && npm start</code></span>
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
                    onClick={fetchMatieres}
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
            {isLoading && matieres.length === 0 ? (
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
            ) : matieres.length === 0 ? (
              /* Empty State */
              <div className="p-16 text-center">
                <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-2xl mb-6">
                  <BookMarked className="w-10 h-10 text-gray-400" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">Aucune matière</h3>
                <p className="text-gray-500 mb-6 max-w-md mx-auto">
                  {searchTerm || departmentFilter !== 'all'
                    ? "Aucun résultat ne correspond à vos critères de recherche. Essayez de modifier vos filtres."
                    : "Commencez par créer votre première matière pour structurer votre programme d'enseignement."
                  }
                </p>
                {canManage && !searchTerm && departmentFilter === 'all' && (
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] hover:from-[#004780] hover:to-[#009AB8] text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <Plus className="w-5 h-5" />
                    Créer une matière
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
                        Nom de la matière
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Département
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Crédits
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
                    {matieres.map((matiere, index) => (
                      <tr 
                        key={matiere.id}
                        className={`${
                          index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                        } hover:bg-blue-50/50 transition-all duration-150 animate-fade-in`}
                        style={{ animationDelay: `${index * 30}ms` }}
                      >
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-md">
                              {matiere.code}
                            </div>
                          </div>
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm font-semibold text-gray-900">{matiere.name}</div>
                        </td>
                        <td className="px-6 py-4">
                          <span className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">
                            {matiere.department_name}
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <span className="inline-flex items-center px-3 py-1 bg-purple-100 text-purple-800 text-xs font-bold rounded-full">
                            {matiere.credits} ECTS
                          </span>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-600">
                            {new Date(matiere.created_at).toLocaleDateString('fr-FR', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric'
                            })}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div className="text-sm text-gray-600">
                            {new Date(matiere.updated_at).toLocaleDateString('fr-FR', {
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
                                onClick={() => handleEdit(matiere)}
                                className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all duration-150 group relative"
                                aria-label="Modifier"
                              >
                                <Edit2 className="w-4 h-4" />
                                <span className="absolute bottom-full right-0 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                  Modifier
                                </span>
                              </button>
                              <button
                                onClick={() => handleDelete(matiere)}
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
          {matieres.length > 0 && (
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
        title={editingMatiere ? 'Modifier la matière' : 'Nouvelle matière'}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Département
            </label>
            <select
              {...register('departmentId', { required: 'Le département est requis' })}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
            >
              <option value="">Sélectionner un département</option>
              {departements.map((dept) => (
                <option key={dept.id} value={dept.id}>
                  {dept.code} - {dept.name}
                </option>
              ))}
            </select>
            {errors.departmentId && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.departmentId.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Nom de la matière
            </label>
            <input
              type="text"
              {...register('name', { required: 'Le nom est requis' })}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              placeholder="Ex: Algorithmique et Structures de Données"
            />
            {errors.name && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Code de la matière
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                {...register('code', { required: 'Le code est requis' })}
                className="flex-1 px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900 uppercase"
                placeholder="Ex: TI-ALGO"
                maxLength={20}
              />
              <button
                type="button"
                onClick={handleGenerateCode}
                disabled={isGeneratingCode || !matiereName || !selectedDepartmentId}
                className="px-4 py-3 bg-gradient-to-r from-purple-600 to-blue-500 hover:from-purple-700 hover:to-blue-600 text-white font-semibold rounded-xl shadow-md hover:shadow-lg transform hover:-translate-y-0.5 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:transform-none flex items-center gap-2 whitespace-nowrap"
                title="Générer automatiquement le code"
              >
                {isGeneratingCode ? (
                  <RefreshCw className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                Générer
              </button>
            </div>
            {errors.code && (
              <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                <AlertCircle className="w-4 h-4" />
                {errors.code.message}
              </p>
            )}
            <p className="text-xs text-gray-500 mt-1">
              Format: 2-20 caractères majuscules (A-Z, 0-9, tirets)
            </p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Crédits
              </label>
              <input
                type="number"
                {...register('credits', {
                  required: 'Les crédits sont requis',
                  min: { value: 1, message: 'Minimum 1' },
                  max: { value: 30, message: 'Maximum 30' }
                })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: 5"
                min="1"
                max="30"
              />
              {errors.credits && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.credits.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Heures par semaine
              </label>
              <input
                type="number"
                {...register('hours_per_week', {
                  min: { value: 1, message: 'Minimum 1' },
                  max: { value: 40, message: 'Maximum 40' }
                })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: 3"
                min="1"
                max="40"
              />
              {errors.hours_per_week && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.hours_per_week.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Description (optionnelle)
            </label>
            <textarea
              {...register('description')}
              rows={3}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900 resize-none"
              placeholder="Description de la matière, objectifs d'apprentissage..."
              maxLength={1000}
            />
            <p className="text-xs text-gray-500 mt-1">
              Maximum 1000 caractères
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
              {editingMatiere ? 'Modifier' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>
    </ErrorBoundary>
  );
};

export default Matieres;
