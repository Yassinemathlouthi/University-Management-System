import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useForm } from 'react-hook-form';
import toast from 'react-hot-toast';
import { Plus, AlertCircle, RefreshCw, CheckCircle, XCircle, Search, ChevronLeft, ChevronRight, Edit2, Trash2, X, Home, Filter } from 'lucide-react';
import DataTable from '../components/DataTable';
import Modal from '../components/Modal';
import ErrorBoundary from '../components/ErrorBoundary';
import { salleService, departementService, equipmentService } from '../services/referentielService';
import { useAuth } from '../context/AuthProvider';
import { checkServiceHealth, getServiceStatusDisplay } from '../services/healthService';

const DEFAULT_ATTRIBUTES = {
  hasProjector: false,
  hasAirConditioning: false,
  seatingType: 'standard'
};

const Salles = () => {
  const { user } = useAuth();
  const [salles, setSalles] = useState([]);
  const [departements, setDepartements] = useState([]);
  const [equipmentTypes, setEquipmentTypes] = useState([]);
  const [selectedEquipment, setSelectedEquipment] = useState([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSalle, setEditingSalle] = useState(null);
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
  const { register, handleSubmit, reset, setValue, watch, formState: { errors } } = useForm({
    defaultValues: {
      attributes: DEFAULT_ATTRIBUTES
    }
  });
  
  const roomNumber = watch('roomNumber');
  const selectedDepartmentId = watch('departmentId');
  const buildingValue = watch('building');
  const floorValue = watch('floor');
  
  const userRoles = user?.roles ? user.roles.map(r => r.code || r) : [];
  const canManage = userRoles.includes('admin') || userRoles.includes('staff');

  const fetchSalles = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setIsLoading(true);
    setError(null);

    try {
      const response = await salleService.getAll({
        page,
        pageSize,
        search: searchTerm,
        departmentId: departmentFilter !== 'all' ? departmentFilter : undefined
      });

      setSalles(response.data || []);
      const totalHeader = response.headers?.['x-total-count'];
      const parsedTotal = Number(totalHeader);
      setTotalCount(Number.isFinite(parsedTotal) ? parsedTotal : response.data?.length || 0);
      setLastUpdated(new Date());
      setError(null);
    } catch (error) {
      if (error.name === 'AbortError' || error.name === 'CanceledError') {
        return;
      }

      console.error('Error loading salles:', error);

      if (error.errorType !== 'service' && !toastIdRef.current) {
        toastIdRef.current = toast.error('Erreur lors du chargement des salles', {
          id: 'salles-error'
        });
        setTimeout(() => { toastIdRef.current = null; }, 5000);
      }

      let errorMessage = 'Erreur lors du chargement des salles';
      if (error.response?.data?.errorType === 'connection' || error.code === 'ECONNREFUSED') {
        errorMessage = "Le service Salles n'est pas démarré. Veuillez démarrer le service sur le port 5005.";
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

  const fetchEquipmentTypes = useCallback(async () => {
    try {
      const response = await equipmentService.getAll();
      // Add stock information to each equipment
      const equipmentWithStock = (response.data || []).map(eq => ({
        ...eq,
        total_stock: eq.total_stock || 0,
        available_stock: eq.available_stock || 0,
        min_stock_alert: eq.min_stock_alert || 5
      }));
      setEquipmentTypes(equipmentWithStock);
    } catch (error) {
      console.error('Error loading equipment types:', error);
      // Fallback to local equipment list if API fails
      setEquipmentTypes([
        { id: '1', code: 'PROJECTOR', name: 'Projecteur', icon: '📽️', total_stock: 50, available_stock: 50, min_stock_alert: 10 },
        { id: '2', code: 'AC', name: 'Climatiseur', icon: '❄️', total_stock: 30, available_stock: 30, min_stock_alert: 5 },
        { id: '3', code: 'WHITEBOARD', name: 'Tableau Blanc', icon: '📋', total_stock: 100, available_stock: 100, min_stock_alert: 20 },
        { id: '4', code: 'SMARTBOARD', name: 'Tableau Interactif', icon: '🖥️', total_stock: 20, available_stock: 20, min_stock_alert: 5 },
        { id: '5', code: 'COMPUTERS', name: 'Ordinateurs', icon: '💻', total_stock: 500, available_stock: 500, min_stock_alert: 20 },
        { id: '6', code: 'SOUND_SYSTEM', name: 'Système Audio', icon: '🔊', total_stock: 15, available_stock: 15, min_stock_alert: 5 },
      ]);
    }
  }, []);

  const checkHealth = async () => {
    try {
      const health = await checkServiceHealth('salles');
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
    fetchSalles();
    fetchDepartements();
    fetchEquipmentTypes();

    // Auto-refresh every 30 seconds for real-time updates
    const refreshInterval = setInterval(() => {
      setIsRefreshing(true);
      Promise.all([fetchSalles(), fetchDepartements(), fetchEquipmentTypes()]).finally(() => {
        setTimeout(() => setIsRefreshing(false), 500);
      });
    }, 30000);

    return () => {
      clearInterval(refreshInterval);
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [fetchSalles, fetchDepartements, fetchEquipmentTypes]);

  // Manual refresh function
  const handleManualRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchSalles(), fetchDepartements(), fetchEquipmentTypes()]);
    setTimeout(() => setIsRefreshing(false), 500);
    toast.success('Données actualisées');
  };

  const validateEquipmentAvailability = () => {
    const unavailableItems = [];
    
    for (const selected of selectedEquipment) {
      const equipmentType = equipmentTypes.find(eq => eq.id === selected.id);
      if (equipmentType) {
        const requestedQty = selected.quantity || 0;
        const availableQty = equipmentType.available_stock || 0;
        
        if (requestedQty > availableQty) {
          unavailableItems.push({
            name: equipmentType.name,
            requested: requestedQty,
            available: availableQty,
            shortage: requestedQty - availableQty
          });
        }
      }
    }
    
    return unavailableItems;
  };

  const handleGenerateCode = async () => {
    const departmentId = watch('departmentId');
    const building = watch('building');
    const floor = watch('floor');
    const roomNumber = watch('roomNumber');
    
    if (!departmentId) {
      toast.error('Veuillez sélectionner un département d\'abord');
      return;
    }
    
    if (!building || building.trim().length === 0) {
      toast.error('Veuillez saisir le bâtiment d\'abord');
      return;
    }
    
    if (!roomNumber || roomNumber.trim().length === 0) {
      toast.error('Veuillez saisir le numéro de salle d\'abord');
      return;
    }

    setIsGeneratingCode(true);
    try {
      const response = await salleService.generateCode({ 
        departmentId,
        building: building.trim(),
        floor: floor?.trim() || '',
        roomNumber: roomNumber.trim()
      });
      if (response.data?.code) {
        setValue('code', response.data.code);
        toast.success(`Code généré: ${response.data.code}`);
      }
    } catch (error) {
      toast.error(error.response?.data?.message || 'Erreur lors de la génération du code');
    } finally {
      setIsGeneratingCode(false);
    }
  };

  const onSubmit = async (data) => {
    try {
      // Validate equipment availability before submission
      const unavailable = validateEquipmentAvailability();
      
      if (unavailable.length > 0) {
        const errorMessages = unavailable.map(item => 
          `❌ ${item.name}: Demandé ${item.requested}, Disponible ${item.available} (Manque ${item.shortage})`
        ).join('\n');
        
        toast.error(
          <div className="text-left">
            <p className="font-bold mb-2">⚠️ Stock insuffisant!</p>
            <div className="text-sm space-y-1">
              {unavailable.map((item, idx) => (
                <div key={idx}>
                  <strong>{item.name}:</strong> Demandé <span className="text-red-600">{item.requested}</span>, 
                  Disponible <span className="text-green-600">{item.available}</span>
                  <span className="text-red-600"> (Manque {item.shortage})</span>
                </div>
              ))}
            </div>
          </div>,
          { duration: 6000 }
        );
        return; // Stop submission
      }
      
      const payload = {
        ...data,
        capacity: Number(data.capacity),
        roomTypeId: data.roomTypeId || null,
        building: data.building?.trim() || '',
        floor: data.floor?.trim() || '',
        roomNumber: data.roomNumber?.trim() || '',
        equipment: selectedEquipment.length > 0 
          ? selectedEquipment.map(eq => `${eq.name} (${eq.quantity || 1})`).join(', ')
          : '',
        selectedEquipmentIds: selectedEquipment.map(eq => ({ 
          equipment_type_id: eq.id, 
          quantity: eq.quantity || 1 
        }))
      };
      
      if (editingSalle) {
        await salleService.update(editingSalle.id, payload);
        toast.success('Salle modifiée avec succès');
      } else {
        await salleService.create(payload);
        toast.success('Salle créée avec succès');
      }
      closeModal();
      fetchSalles();
      // Refresh equipment list to show updated stock
      fetchEquipmentTypes();
    } catch (error) {
      toast.error(error.response?.data?.message || 'Une erreur est survenue');
    }
  };

  const handleEdit = async (salle) => {
    setEditingSalle(salle);
    setValue('departmentId', salle.department_id);
    setValue('roomTypeId', salle.room_type_id || '');
    setValue('building', salle.building || '');
    setValue('floor', salle.floor || '');
    setValue('roomNumber', salle.room_number || '');
    setValue('code', salle.code);
    setValue('name', salle.name);
    setValue('capacity', salle.capacity);
    setValue('equipment', salle.equipment || '');
    
    // Fetch existing equipment for this room
    try {
      const response = await equipmentService.getRoomEquipment(salle.id);
      const roomEquipment = response.data || [];
      
      // Map to selectedEquipment format
      const mappedEquipment = roomEquipment.map(re => {
        const equipType = equipmentTypes.find(et => et.id === re.equipment_type_id);
        return {
          id: re.equipment_type_id,
          name: equipType?.name || re.name,
          icon: equipType?.icon || re.icon || '📦',
          quantity: re.quantity || 1,
          available_stock: equipType?.available_stock || 0,
          total_stock: equipType?.total_stock || 0
        };
      });
      
      setSelectedEquipment(mappedEquipment);
    } catch (error) {
      console.log('No existing equipment or error fetching:', error);
      setSelectedEquipment([]);
    }
    
    setIsModalOpen(true);
  };

  const handleDelete = async (salle) => {
    if (window.confirm('Êtes-vous sûr de vouloir supprimer cette salle ?')) {
      try {
        await salleService.delete(salle.id);
        toast.success('Salle supprimée avec succès');
        fetchSalles();
      } catch (error) {
        toast.error(error.response?.data?.message || 'Erreur lors de la suppression');
      }
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingSalle(null);
    setSelectedEquipment([]);
    reset({ attributes: DEFAULT_ATTRIBUTES });
  };

  const columns = [
    {
      accessorKey: 'code',
      header: 'Code',
    },
    {
      accessorKey: 'name',
      header: 'Nom de la salle',
    },
    {
      accessorKey: 'capacity',
      header: 'Capacité',
    },
    {
      accessorKey: 'department_name',
      header: 'Département',
    },
    {
      accessorKey: 'equipment_list',
      header: 'Équipements',
      cell: ({ row }) => {
        const equipmentList = row.original.equipment_list;
        return equipmentList ? equipmentList : '—';
      }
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
  const attributesWatch = watch('attributes');

  // Room type badge colors
  const getRoomTypeBadge = (seatingType) => {
    const types = {
      'amphi': { label: 'Amphithéâtre', bg: 'bg-purple-100', text: 'text-purple-800' },
      'laboratoire': { label: 'Laboratoire', bg: 'bg-green-100', text: 'text-green-800' },
      'standard': { label: 'Salle', bg: 'bg-blue-100', text: 'text-blue-800' }
    };
    return types[seatingType] || types['standard'];
  };

  return (
    <ErrorBoundary message="Une erreur est survenue lors du chargement des salles.">
      <div className="min-h-screen bg-gradient-to-br from-gray-50 via-blue-50/30 to-cyan-50/30">
        {/* Page Header */}
        <div className="bg-white border-b border-gray-200 shadow-sm">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
              <div>
                <div className="flex items-center gap-3 mb-2">
                  <div className="w-10 h-10 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-xl flex items-center justify-center shadow-lg">
                    <Home className="w-6 h-6 text-white" />
                  </div>
                  <div>
                    <h1 className="text-3xl font-bold text-gray-900">Salles</h1>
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
                  Ajouter une salle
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
                        Service Salles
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
                    Service Salles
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
                          <span>Ou démarrez manuellement : <code className="px-2 py-0.5 bg-yellow-200 text-yellow-900 rounded font-mono text-xs">cd microservices/service-salles && npm start</code></span>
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
                    onClick={fetchSalles}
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
            {isLoading && salles.length === 0 ? (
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
            ) : salles.length === 0 ? (
              /* Empty State */
              <div className="p-16 text-center">
                <div className="inline-flex items-center justify-center w-20 h-20 bg-gradient-to-br from-gray-100 to-gray-200 rounded-2xl mb-6">
                  <Home className="w-10 h-10 text-gray-400" />
                </div>
                <h3 className="text-xl font-bold text-gray-900 mb-2">Aucune salle</h3>
                <p className="text-gray-500 mb-6 max-w-md mx-auto">
                  {searchTerm || departmentFilter !== 'all'
                    ? "Aucun résultat ne correspond à vos critères de recherche. Essayez de modifier vos filtres."
                    : "Commencez par créer votre première salle pour gérer les espaces d'enseignement."
                  }
                </p>
                {canManage && !searchTerm && departmentFilter === 'all' && (
                  <button
                    onClick={() => setIsModalOpen(true)}
                    className="inline-flex items-center gap-2 px-6 py-3 bg-gradient-to-r from-[#005B9A] to-[#00B8D4] hover:from-[#004780] hover:to-[#009AB8] text-white font-semibold rounded-xl shadow-lg hover:shadow-xl transform hover:-translate-y-0.5 transition-all duration-200"
                  >
                    <Plus className="w-5 h-5" />
                    Créer une salle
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
                        Nom de la salle
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Département
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Type
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Capacité
                      </th>
                      <th className="px-6 py-4 text-left text-xs font-bold text-gray-700 uppercase tracking-wider">
                        Équipements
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
                    {salles.map((salle, index) => {
                      const attrs = salle.attributes || {};
                      const roomType = getRoomTypeBadge(attrs.seatingType || 'standard');
                      return (
                        <tr 
                          key={salle.id}
                          className={`${
                            index % 2 === 0 ? 'bg-white' : 'bg-gray-50/50'
                          } hover:bg-blue-50/50 transition-all duration-150 animate-fade-in`}
                          style={{ animationDelay: `${index * 30}ms` }}
                        >
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-gradient-to-br from-[#005B9A] to-[#00B8D4] rounded-lg flex items-center justify-center text-white font-bold text-xs shadow-md">
                                {salle.code}
                              </div>
                            </div>
                          </td>
                          <td className="px-6 py-4">
                            <div className="text-sm font-semibold text-gray-900">{salle.name}</div>
                          </td>
                          <td className="px-6 py-4">
                            <span className="inline-flex items-center px-3 py-1 bg-blue-100 text-blue-800 text-xs font-medium rounded-full">
                              {salle.department_name}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className={`inline-flex items-center px-3 py-1 ${roomType.bg} ${roomType.text} text-xs font-bold rounded-full`}>
                              {roomType.label}
                            </span>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <span className="inline-flex items-center px-3 py-1 bg-orange-100 text-orange-800 text-xs font-bold rounded-full">
                              {salle.capacity} places
                            </span>
                          </td>
                          <td className="px-6 py-4">
                            <div className="text-sm text-gray-600 space-y-1">
                              {attrs.hasProjector && <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs mr-1">📽️ Projecteur</div>}
                              {attrs.hasAirConditioning && <div className="inline-flex items-center gap-1 px-2 py-0.5 bg-gray-100 text-gray-700 rounded text-xs">❄️ Climatisation</div>}
                              {!attrs.hasProjector && !attrs.hasAirConditioning && <span className="text-gray-400">—</span>}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-600">
                              {new Date(salle.created_at).toLocaleDateString('fr-FR', {
                                day: '2-digit',
                                month: 'short',
                                year: 'numeric'
                              })}
                            </div>
                          </td>
                          <td className="px-6 py-4 whitespace-nowrap">
                            <div className="text-sm text-gray-600">
                              {new Date(salle.updated_at).toLocaleDateString('fr-FR', {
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
                                  onClick={() => handleEdit(salle)}
                                  className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-all duration-150 group relative"
                                  aria-label="Modifier"
                                >
                                  <Edit2 className="w-4 h-4" />
                                  <span className="absolute bottom-full right-0 mb-2 px-2 py-1 bg-gray-900 text-white text-xs rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
                                    Modifier
                                  </span>
                                </button>
                                <button
                                  onClick={() => handleDelete(salle)}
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
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Pagination */}
          {salles.length > 0 && (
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
        title={editingSalle ? 'Modifier la salle' : 'Nouvelle salle'}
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

          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Bâtiment
              </label>
              <input
                type="text"
                {...register('building', { required: 'Le bâtiment est requis' })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: B1, LAB"
              />
              {errors.building && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.building.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Étage
              </label>
              <input
                type="text"
                {...register('floor')}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: RDC, 1, 2"
              />
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                N° Salle
              </label>
              <input
                type="text"
                {...register('roomNumber', { required: 'Le numéro est requis' })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: 201, 01"
              />
              {errors.roomNumber && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.roomNumber.message}
                </p>
              )}
            </div>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Code de la salle
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                {...register('code', { required: 'Le code est requis' })}
                className="flex-1 px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: B1-201, LAB-TI-01"
              />
              <button
                type="button"
                onClick={handleGenerateCode}
                disabled={isGeneratingCode || !selectedDepartmentId || !buildingValue || !roomNumber}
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
              Format: BATIMENT-NUMERO ou LAB-DEPT-NUMERO
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Nom de la salle
            </label>
            <input
              type="text"
              {...register('name', { required: 'Le nom est requis' })}
              className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              placeholder="Ex: Amphi Informatique, Laboratoire Réseaux"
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
                Capacité
              </label>
              <input
                type="number"
                {...register('capacity', {
                  required: 'La capacité est requise',
                  valueAsNumber: true,
                  min: { value: 1, message: 'Minimum 1' },
                  max: { value: 500, message: 'Maximum 500' }
                })}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
                placeholder="Ex: 120"
                min="1"
                max="500"
              />
              {errors.capacity && (
                <p className="text-red-600 text-sm mt-2 flex items-center gap-1">
                  <AlertCircle className="w-4 h-4" />
                  {errors.capacity.message}
                </p>
              )}
            </div>

            <div>
              <label className="block text-sm font-semibold text-gray-700 mb-2">
                Type de salle
              </label>
              <select
                {...register('roomTypeId')}
                className="w-full px-4 py-3 bg-gray-50 border-2 border-gray-200 rounded-xl focus:ring-2 focus:ring-[#005B9A] focus:border-transparent transition-all text-gray-900"
              >
                <option value="">Sélectionner (optionnel)</option>
                <option value="1">Salle de cours</option>
                <option value="2">Amphithéâtre</option>
                <option value="3">Laboratoire</option>
                <option value="4">Salle informatique</option>
                <option value="5">Atelier</option>
              </select>
            </div>
          </div>

          {editingSalle && selectedEquipment.length > 0 && (
            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 p-5 rounded-xl border-2 border-blue-200">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                  <span className="text-2xl">🏗️</span>
                  Équipements actuels de cette salle
                </h3>
                <span className="px-3 py-1 bg-blue-600 text-white text-sm font-bold rounded-full">
                  {selectedEquipment.length} équipement{selectedEquipment.length > 1 ? 's' : ''}
                </span>
              </div>
              
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {selectedEquipment.map((eq) => {
                  const equipType = equipmentTypes.find(e => e.id === eq.id);
                  const maxAvailable = (equipType?.available_stock || 0) + eq.quantity;
                  
                  return (
                    <div key={eq.id} className="bg-white p-4 rounded-lg border-2 border-gray-200 shadow-sm hover:shadow-md transition-all">
                      <div className="flex items-start gap-3">
                        <div className="w-14 h-14 flex items-center justify-center bg-gradient-to-br from-blue-100 to-indigo-100 border-2 border-blue-300 rounded-xl shadow-sm">
                          <span className="text-3xl">{eq.icon || '📦'}</span>
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-2">
                            <h4 className="font-bold text-gray-800 truncate">{eq.name}</h4>
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedEquipment(selectedEquipment.filter(e => e.id !== eq.id));
                                toast.info(`${eq.name} retiré`);
                              }}
                              className="text-red-600 hover:text-red-800 hover:bg-red-50 p-1 rounded-full transition-all"
                              title="Retirer cet équipement"
                            >
                              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                              </svg>
                            </button>
                          </div>
                          
                          <div className="flex items-center gap-2 mb-2">
                            <label className="text-sm font-medium text-gray-600">Quantité:</label>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const newQty = Math.max(1, eq.quantity - 1);
                                  setSelectedEquipment(selectedEquipment.map(e => 
                                    e.id === eq.id ? { ...e, quantity: newQty } : e
                                  ));
                                }}
                                className="w-7 h-7 flex items-center justify-center bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-lg transition-all"
                              >
                                −
                              </button>
                              <input
                                type="number"
                                min="1"
                                max={maxAvailable}
                                value={eq.quantity}
                                onChange={(e) => {
                                  const newQty = Math.min(maxAvailable, Math.max(1, parseInt(e.target.value) || 1));
                                  setSelectedEquipment(selectedEquipment.map(e => 
                                    e.id === eq.id ? { ...e, quantity: newQty } : e
                                  ));
                                }}
                                className="w-16 px-2 py-1 text-center font-bold border-2 border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const newQty = Math.min(maxAvailable, eq.quantity + 1);
                                  if (newQty > eq.quantity) {
                                    setSelectedEquipment(selectedEquipment.map(e => 
                                      e.id === eq.id ? { ...e, quantity: newQty } : e
                                    ));
                                  }
                                }}
                                disabled={eq.quantity >= maxAvailable}
                                className="w-7 h-7 flex items-center justify-center bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          
                          <div className="text-xs text-gray-600">
                            <span className="font-semibold">Stock disponible:</span> {maxAvailable - eq.quantity} / {equipType?.total_stock || 0}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              
              <p className="text-xs text-gray-600 mt-3 italic flex items-center gap-1">
                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Vous pouvez modifier les quantités ou retirer des équipements. Ajoutez-en de nouveaux ci-dessous.
              </p>
            </div>
          )}

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Équipements disponibles
            </label>
            <div className="space-y-2 max-h-64 overflow-y-auto p-4 bg-gray-50 border-2 border-gray-200 rounded-xl">
              {equipmentTypes.length === 0 ? (
                <p className="text-sm text-gray-500 text-center py-4">Chargement des équipements...</p>
              ) : (
                equipmentTypes.map((equipment) => {
                  const isSelected = selectedEquipment.some(eq => eq.id === equipment.id);
                  const selectedItem = selectedEquipment.find(eq => eq.id === equipment.id);
                  const availableQty = equipment.available_stock || 0;
                  const totalStock = equipment.total_stock || 0;
                  const isOutOfStock = availableQty === 0;
                  const isLowStock = availableQty > 0 && availableQty <= (equipment.min_stock_alert || 5);
                  const requestedQty = selectedItem?.quantity || 0;
                  const exceedsStock = requestedQty > availableQty;
                  
                  return (
                    <div 
                      key={equipment.id} 
                      className={`flex items-center justify-between p-3 rounded-lg border transition-all ${
                        isOutOfStock 
                          ? 'bg-red-50 border-red-200 opacity-60' 
                          : exceedsStock
                          ? 'bg-orange-50 border-orange-300'
                          : isLowStock
                          ? 'bg-yellow-50 border-yellow-200'
                          : 'bg-white border-gray-200 hover:border-blue-300'
                      }`}
                    >
                      <div className="flex items-center gap-3 flex-1">
                        <input
                          type="checkbox"
                          id={`equipment-${equipment.id}`}
                          checked={isSelected}
                          disabled={isOutOfStock}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedEquipment([...selectedEquipment, { ...equipment, quantity: 1 }]);
                            } else {
                              setSelectedEquipment(selectedEquipment.filter(eq => eq.id !== equipment.id));
                            }
                          }}
                          className="w-5 h-5 text-[#005B9A] border-2 border-gray-300 rounded focus:ring-2 focus:ring-[#005B9A] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                        />
                        <label htmlFor={`equipment-${equipment.id}`} className="flex items-center gap-3 cursor-pointer flex-1">
                          <div className="flex flex-col items-center justify-center w-20 p-2 bg-gradient-to-br from-gray-50 to-gray-100 border-2 border-gray-300 rounded-xl shadow-sm hover:shadow-md hover:scale-105 transition-all">
                            <span className="text-4xl mb-1">{equipment.icon || '📦'}</span>
                            <span className="text-[10px] font-semibold text-gray-600 text-center leading-tight">{equipment.name.split(' ')[0]}</span>
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <span className={`font-bold text-base ${isOutOfStock ? 'text-gray-400' : 'text-gray-800'}`}>
                                {equipment.name}
                              </span>
                              {isOutOfStock && (
                                <span className="px-2 py-0.5 bg-red-600 text-white text-xs font-bold rounded">
                                  RUPTURE
                                </span>
                              )}
                              {!isOutOfStock && isLowStock && (
                                <span className="px-2 py-0.5 bg-yellow-500 text-white text-xs font-bold rounded">
                                  STOCK BAS
                                </span>
                              )}
                              {exceedsStock && (
                                <span className="px-2 py-0.5 bg-orange-600 text-white text-xs font-bold rounded animate-pulse">
                                  INSUFFISANT
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 mt-1">
                              <span className={`text-xs font-semibold ${
                                isOutOfStock ? 'text-red-600' : 
                                isLowStock ? 'text-yellow-700' : 
                                'text-green-600'
                              }`}>
                                📦 Disponible: {availableQty} / {totalStock}
                              </span>
                            </div>
                            {equipment.description && (
                              <p className="text-xs text-gray-500 mt-0.5">{equipment.description}</p>
                            )}
                          </div>
                        </label>
                      </div>
                      
                      {isSelected && (
                        <div className="flex items-center gap-2 ml-4">
                          <label htmlFor={`quantity-${equipment.id}`} className="text-sm font-medium text-gray-600 whitespace-nowrap">
                            Quantité:
                          </label>
                          <input
                            type="number"
                            id={`quantity-${equipment.id}`}
                            min="1"
                            max={availableQty}
                            value={selectedItem?.quantity || 1}
                            onChange={(e) => {
                              const newQuantity = parseInt(e.target.value) || 1;
                              setSelectedEquipment(selectedEquipment.map(eq => 
                                eq.id === equipment.id ? { ...eq, quantity: newQuantity } : eq
                              ));
                            }}
                            className={`w-20 px-3 py-1.5 border-2 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent text-center font-semibold ${
                              exceedsStock 
                                ? 'border-red-500 bg-red-50 text-red-700' 
                                : 'border-gray-300'
                            }`}
                          />
                          <span className={`text-xs font-medium ${exceedsStock ? 'text-red-600' : 'text-gray-500'}`}>
                            / {availableQty}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            <p className="text-xs text-gray-500 mt-2">
              Sélectionnez les équipements disponibles dans cette salle et indiquez les quantités
            </p>
            
            {selectedEquipment.length > 0 && (
              <div className="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="text-sm font-semibold text-gray-700 mb-2">Équipements sélectionnés:</p>
                <div className="flex flex-wrap gap-2">
                  {selectedEquipment.map(eq => {
                    const equipType = equipmentTypes.find(e => e.id === eq.id);
                    const availableQty = equipType?.available_stock || 0;
                    const exceedsStock = eq.quantity > availableQty;
                    
                    return (
                      <span 
                        key={eq.id} 
                        className={`inline-flex items-center gap-1 px-3 py-1 border rounded-full text-sm font-medium ${
                          exceedsStock
                            ? 'bg-red-50 border-red-400 text-red-700 animate-pulse'
                            : 'bg-white border-blue-300 text-gray-700'
                        }`}
                      >
                        {eq.icon || '📦'} {eq.name} × {eq.quantity}
                        {exceedsStock && (
                          <span className="ml-1 text-xs">⚠️</span>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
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
              {editingSalle ? 'Modifier' : 'Créer'}
            </button>
          </div>
        </form>
      </Modal>
    </ErrorBoundary>
  );
};

export default Salles;
