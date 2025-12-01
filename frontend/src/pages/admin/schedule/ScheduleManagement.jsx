import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Box,
  Container,
  Paper,
  Typography,
  Grid,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  IconButton,
  Tooltip,
  Fade,
  Fab,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Button,
  Chip
} from '@mui/material';
import {
  Add as AddIcon,
  Refresh as RefreshIcon,
  Settings as SettingsIcon,
  ViewWeek as ViewWeekIcon,
  CalendarMonth as CalendarMonthIcon,
  ViewAgenda as ViewAgendaIcon,
  AutoAwesome as AutoIcon,
  Visibility as VisibilityIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Download as DownloadIcon,
  CheckCircle as CheckCircleIcon
} from '@mui/icons-material';
import ScheduleCalendarGrid from './components/ScheduleCalendarGrid';
import WeeklyCalendarView from './components/WeeklyCalendarView';
import SessionCreateModal from './components/SessionCreateModalSimple';
import SessionEditModal from './components/SessionEditModal';
import EquipmentManager from './components/EquipmentManager';
import InteractiveCard from './components/InteractiveCard';
import AutoScheduleGeneratorModal from './components/AutoScheduleGeneratorModal';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

// Department configuration with icons and colors
const DEPARTMENT_CONFIG = {
  'Génie Civil': { icon: '🏗️', color: '#1976d2', code: 'GC' },
  'Génie Électrique': { icon: '⚡', color: '#f57c00', code: 'GE' },
  'Génie Mécanique': { icon: '⚙️', color: '#d32f2f', code: 'GM' },
  'Technologies de l\'Informatique': { icon: '💻', color: '#388e3c', code: 'TI' }
};

function ScheduleManagement() {
  const [view, setView] = useState('calendar'); // calendar | equipment | templates
  const [calendarView, setCalendarView] = useState('weekly'); // weekly | grid
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Filter state
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [groups, setGroups] = useState([]);
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedProgram, setSelectedProgram] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  
  // Schedule data
  const [sessions, setSessions] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  
  // Templates data
  const [templates, setTemplates] = useState([]);
  
  // Modal state
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [autoGeneratorOpen, setAutoGeneratorOpen] = useState(false);
  const [selectedSession, setSelectedSession] = useState(null);
  const [prefilledData, setPrefilledData] = useState(null);

  // Load initial data
  useEffect(() => {
    loadDepartments();
    loadTimeSlots();
  }, []);

  // Load programs when department changes
  useEffect(() => {
    if (selectedDepartment) {
      loadPrograms(selectedDepartment);
    } else {
      setPrograms([]);
      setSelectedProgram('');
    }
  }, [selectedDepartment]);

  // Load groups when program changes
  useEffect(() => {
    if (selectedProgram) {
      loadGroups(selectedProgram);
    } else {
      setGroups([]);
      setSelectedGroup('');
    }
  }, [selectedProgram]);

  // Load sessions when filters change
  useEffect(() => {
    if (selectedGroup) {
      loadSessions();
    }
  }, [selectedGroup]);

  const loadDepartments = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      console.log('Token for departments:', token ? token.substring(0, 20) + '...' : 'NO TOKEN');
      const response = await axios.get(`${API_URL}/api/departements`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      console.log('Departments response:', response.data);
      console.log('Number of departments:', response.data?.length || 0);
      console.log('First department structure:', response.data?.[0]);
      console.log('First department keys:', response.data?.[0] ? Object.keys(response.data[0]) : 'no data');
      setDepartments(response.data || []);
    } catch (error) {
      console.error('Error loading departments:', error);
      console.error('Error details:', error.response?.data);
      setError('Failed to load departments: ' + (error.response?.data?.message || error.message));
    }
  };

  const loadPrograms = async (departmentId) => {
    try {
      const token = localStorage.getItem('accessToken');
      console.log('Loading programs for department:', departmentId);
      const response = await axios.get(`${API_URL}/api/specialites?departmentId=${departmentId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      console.log('Programs loaded:', response.data);
      console.log('Number of programs:', response.data?.length);
      setPrograms(response.data);
    } catch (error) {
      console.error('Error loading programs:', error);
      console.error('Error details:', error.response?.data);
    }
  };

  const loadGroups = async (programId) => {
    try {
      const token = localStorage.getItem('accessToken');
      console.log('Loading groups for program:', programId);
      const response = await axios.get(`${API_URL}/api/groupes?programId=${programId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      console.log('Groups loaded:', response.data);
      console.log('Number of groups:', response.data?.length);
      setGroups(response.data);
    } catch (error) {
      console.error('Error loading groups:', error);
      console.error('Error details:', error.response?.data);
    }
  };

  const loadTimeSlots = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/time-slots`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setTimeSlots(response.data);
    } catch (error) {
      console.error('Error loading time slots:', error);
    }
  };

  const loadSessions = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (selectedDepartment) params.append('department', selectedDepartment);
      if (selectedProgram) params.append('program', selectedProgram);
      if (selectedGroup) params.append('group', selectedGroup);
      
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/sessions?${params}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setSessions(response.data);
    } catch (error) {
      console.error('Error loading sessions:', error);
      setError('Failed to load schedule sessions');
    } finally {
      setLoading(false);
    }
  };

  const handleCellClick = (day, timeSlot) => {
    // Open create modal with prefilled day and time
    setPrefilledData({
      day_of_week: day,
      start_time: timeSlot.start_time,
      end_time: timeSlot.end_time,
      group_id: selectedGroup
    });
    setCreateModalOpen(true);
  };

  const handleSessionClick = (session) => {
    setSelectedSession(session);
    setEditModalOpen(true);
  };

  const handleCreateSuccess = () => {
    setCreateModalOpen(false);
    setPrefilledData(null);
    loadSessions();
  };

  const handleEditSuccess = () => {
    setEditModalOpen(false);
    setSelectedSession(null);
    loadSessions();
  };

  // Template management functions
  const loadTemplates = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedDepartment) params.append('department_id', selectedDepartment);
      if (selectedProgram) params.append('specialty_id', selectedProgram);
      if (selectedGroup) params.append('group_id', selectedGroup);
      
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/templates?${params}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setTemplates(response.data.templates || []);
    } catch (error) {
      console.error('Error loading templates:', error);
      setError('Failed to load schedule templates');
    } finally {
      setLoading(false);
    }
  };

  const handleAutoGenerated = (templateId) => {
    setAutoGeneratorOpen(false);
    setView('templates');
    loadTemplates();
  };

  const handleViewTemplate = (template) => {
    setSelectedGroup(template.group_id);
    setView('calendar');
    loadSessions();
  };

  const handleDeleteTemplate = async (templateId) => {
    if (!confirm('Êtes-vous sûr de vouloir supprimer cet emploi du temps ?')) return;

    try {
      const token = localStorage.getItem('accessToken');
      await axios.delete(`${API_URL}/api/schedules/admin/templates/${templateId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      loadTemplates();
    } catch (error) {
      console.error('Error deleting template:', error);
      alert('Erreur lors de la suppression');
    }
  };

  const handleActivateTemplate = async (templateId) => {
    try {
      const token = localStorage.getItem('accessToken');
      await axios.post(`${API_URL}/api/schedules/admin/templates/${templateId}/activate`, {}, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      loadTemplates();
    } catch (error) {
      console.error('Error activating template:', error);
      alert('Erreur lors de l\'activation');
    }
  };

  // Load templates when view changes to templates
  useEffect(() => {
    if (view === 'templates') {
      loadTemplates();
    }
  }, [view, selectedDepartment, selectedProgram, selectedGroup]);

  const handleDeleteSuccess = () => {
    setEditModalOpen(false);
    setSelectedSession(null);
    loadSessions();
  };

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4, pb: 10 }}>
      <Paper sx={{ p: 3, position: 'relative', zIndex: 1 }}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Typography variant="h4" component="h1">
            📅 Gestion des Emplois du Temps
          </Typography>
          <Box sx={{ display: 'flex', gap: 1 }}>
            <Tooltip title="Rafraîchir">
              <IconButton onClick={loadSessions} disabled={!selectedGroup}>
                <RefreshIcon />
              </IconButton>
            </Tooltip>
          </Box>
        </Box>

        {/* Tabs */}
        <Tabs value={view} onChange={(e, val) => setView(val)} sx={{ mb: 3, position: 'relative', zIndex: 2 }}>
          <Tab icon={<ViewWeekIcon />} label="Calendrier" value="calendar" />
          <Tab icon={<ViewAgendaIcon />} label="Emplois du Temps" value="templates" />
          <Tab icon={<SettingsIcon />} label="Gestion Équipements" value="equipment" />
        </Tabs>

        {view === 'calendar' && (
          <>
            {/* Department Selection */}
            <Fade in={true}>
              <Box sx={{ mb: 4 }}>
                <Typography variant="h6" gutterBottom sx={{ fontWeight: 600, mb: 2 }}>
                  Sélectionnez un Département
                </Typography>
                <Grid container spacing={2}>
                  {departments.map((dept) => {
                    const config = DEPARTMENT_CONFIG[dept.name] || { icon: '🏢', color: '#757575', code: dept.name.substring(0, 2) };
                    return (
                      <Grid item xs={12} sm={6} md={3} key={dept.id}>
                        <InteractiveCard
                          title={dept.name}
                          subtitle={config.code}
                          icon={config.icon}
                          color={config.color}
                          selected={selectedDepartment === dept.id}
                          onClick={() => {
                            setSelectedDepartment(dept.id);
                            setSelectedProgram('');
                            setSelectedGroup('');
                          }}
                        />
                      </Grid>
                    );
                  })}
                </Grid>
              </Box>
            </Fade>

            {/* Program Selection */}
            {selectedDepartment && (
              <Fade in={true}>
                <Box sx={{ mb: 4 }}>
                  <Typography variant="h6" gutterBottom sx={{ fontWeight: 600, mb: 2 }}>
                    Sélectionnez une Spécialité
                  </Typography>
                  <Grid container spacing={2}>
                    {programs.map((prog) => (
                      <Grid item xs={12} sm={6} md={4} key={prog.id}>
                        <InteractiveCard
                          title={prog.name}
                          subtitle={`${prog.levels_count || 0} niveaux`}
                          icon="📚"
                          color="#1976d2"
                          selected={selectedProgram === prog.id}
                          onClick={() => {
                            setSelectedProgram(prog.id);
                            setSelectedGroup('');
                          }}
                        />
                      </Grid>
                    ))}
                  </Grid>
                </Box>
              </Fade>
            )}

            {/* Group Selection */}
            {selectedProgram && (
              <Fade in={true}>
                <Box sx={{ mb: 4 }}>
                  <Typography variant="h6" gutterBottom sx={{ fontWeight: 600, mb: 2 }}>
                    Sélectionnez un Groupe
                  </Typography>
                  <Grid container spacing={2}>
                    {groups.map((group) => (
                      <Grid item xs={12} sm={6} md={3} key={group.id}>
                        <InteractiveCard
                          title={group.name}
                          subtitle={`Niveau ${group.level_name || 'N/A'}`}
                          icon="👥"
                          color="#388e3c"
                          selected={selectedGroup === group.id}
                          onClick={() => setSelectedGroup(group.id)}
                          badge={group.student_count ? `${group.student_count} étudiants` : null}
                        />
                      </Grid>
                    ))}
                  </Grid>
                </Box>
              </Fade>
            )}

            {/* Calendar View Toggle */}
            {selectedGroup && (
              <Box sx={{ display: 'flex', justifyContent: 'flex-end', mb: 2 }}>
                <Box sx={{ display: 'flex', gap: 1, bgcolor: 'grey.100', borderRadius: 1, p: 0.5 }}>
                  <Tooltip title="Vue Hebdomadaire">
                    <IconButton
                      size="small"
                      onClick={() => setCalendarView('weekly')}
                      sx={{
                        bgcolor: calendarView === 'weekly' ? 'primary.main' : 'transparent',
                        color: calendarView === 'weekly' ? 'white' : 'text.secondary',
                        '&:hover': {
                          bgcolor: calendarView === 'weekly' ? 'primary.dark' : 'grey.200'
                        }
                      }}
                    >
                      <CalendarMonthIcon />
                    </IconButton>
                  </Tooltip>
                  <Tooltip title="Vue Grille">
                    <IconButton
                      size="small"
                      onClick={() => setCalendarView('grid')}
                      sx={{
                        bgcolor: calendarView === 'grid' ? 'primary.main' : 'transparent',
                        color: calendarView === 'grid' ? 'white' : 'text.secondary',
                        '&:hover': {
                          bgcolor: calendarView === 'grid' ? 'primary.dark' : 'grey.200'
                        }
                      }}
                    >
                      <ViewAgendaIcon />
                    </IconButton>
                  </Tooltip>
                </Box>
              </Box>
            )}

            {/* Error Display */}
            {error && (
              <Alert severity="error" sx={{ mb: 3 }}>
                {error}
              </Alert>
            )}

            {/* Loading State */}
            {loading && (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            )}

            {/* Calendar View */}
            {!loading && selectedGroup && (
              <>
                {calendarView === 'weekly' ? (
                  <WeeklyCalendarView
                    sessions={sessions}
                    onSessionClick={handleSessionClick}
                    onSessionEdit={handleSessionClick}
                    onSessionDelete={(session) => {
                      setSelectedSession(session);
                      setEditModalOpen(true);
                    }}
                    onCellClick={handleCellClick}
                  />
                ) : (
                  <ScheduleCalendarGrid
                    sessions={sessions}
                    timeSlots={timeSlots}
                    onCellClick={handleCellClick}
                    onSessionClick={handleSessionClick}
                  />
                )}
              </>
            )}

            {/* No Selection State */}
            {!loading && !selectedGroup && (
              <Box sx={{ textAlign: 'center', p: 6 }}>
                <Typography variant="h6" color="text.secondary">
                  Sélectionnez un département, une spécialité et un groupe pour afficher l'emploi du temps
                </Typography>
              </Box>
            )}
          </>
        )}

        {view === 'templates' && (
          <>
            {/* Filters */}
            <Box sx={{ mb: 4 }}>
              <Grid container spacing={2}>
                <Grid item xs={12} md={4}>
                  <FormControl fullWidth>
                    <InputLabel>Département</InputLabel>
                    <Select
                      value={selectedDepartment}
                      label="Département"
                      onChange={(e) => setSelectedDepartment(e.target.value)}
                    >
                      <MenuItem value="">Tous</MenuItem>
                      {departments.map((dept) => (
                        <MenuItem key={dept.id} value={dept.id}>
                          {dept.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} md={4}>
                  <FormControl fullWidth disabled={!selectedDepartment}>
                    <InputLabel>Spécialité</InputLabel>
                    <Select
                      value={selectedProgram}
                      label="Spécialité"
                      onChange={(e) => setSelectedProgram(e.target.value)}
                    >
                      <MenuItem value="">Toutes</MenuItem>
                      {programs.map((prog) => (
                        <MenuItem key={prog.id} value={prog.id}>
                          {prog.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                </Grid>

                <Grid item xs={12} md={4}>
                  <Box sx={{ display: 'flex', gap: 1, height: '100%' }}>
                    <Button
                      variant="contained"
                      color="primary"
                      startIcon={<AutoIcon />}
                      onClick={() => setAutoGeneratorOpen(true)}
                      fullWidth
                      sx={{ height: 56 }}
                    >
                      Générer Automatiquement
                    </Button>
                  </Box>
                </Grid>
              </Grid>
            </Box>

            {/* Templates Table */}
            {loading ? (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            ) : templates.length > 0 ? (
              <Box sx={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e0e0e0' }}>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Nom</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Groupe</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Créé par</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Date</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Type</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Séances</th>
                      <th style={{ padding: '12px', textAlign: 'left', fontWeight: 600 }}>Statut</th>
                      <th style={{ padding: '12px', textAlign: 'center', fontWeight: 600 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {templates.map((template) => (
                      <tr key={template.id} style={{ borderBottom: '1px solid #f0f0f0' }}>
                        <td style={{ padding: '12px' }}>{template.name}</td>
                        <td style={{ padding: '12px' }}>{template.group_name || 'N/A'}</td>
                        <td style={{ padding: '12px' }}>
                          {template.is_auto_generated ? '🤖 Auto' : '👤 ' + (template.created_by_name || 'Manuel')}
                        </td>
                        <td style={{ padding: '12px' }}>
                          {new Date(template.created_at).toLocaleDateString('fr-FR')}
                        </td>
                        <td style={{ padding: '12px' }}>
                          <Chip
                            label={template.is_auto_generated ? 'Auto' : 'Manuel'}
                            size="small"
                            color={template.is_auto_generated ? 'secondary' : 'default'}
                          />
                        </td>
                        <td style={{ padding: '12px' }}>{template.actual_sessions_count || 0}</td>
                        <td style={{ padding: '12px' }}>
                          <Chip
                            label={template.status}
                            size="small"
                            color={
                              template.status === 'active' ? 'success' :
                              template.status === 'draft' ? 'warning' : 'default'
                            }
                          />
                        </td>
                        <td style={{ padding: '12px', textAlign: 'center' }}>
                          <Box sx={{ display: 'flex', gap: 0.5, justifyContent: 'center' }}>
                            <Tooltip title="Voir">
                              <IconButton
                                size="small"
                                onClick={() => handleViewTemplate(template)}
                                color="primary"
                              >
                                <VisibilityIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                            {template.status !== 'active' && (
                              <Tooltip title="Activer">
                                <IconButton
                                  size="small"
                                  onClick={() => handleActivateTemplate(template.id)}
                                  color="success"
                                >
                                  <CheckCircleIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            <Tooltip title="Supprimer">
                              <IconButton
                                size="small"
                                onClick={() => handleDeleteTemplate(template.id)}
                                color="error"
                              >
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </Box>
            ) : (
              <Box sx={{ textAlign: 'center', p: 6 }}>
                <Typography variant="h6" color="text.secondary" gutterBottom>
                  Aucun emploi du temps trouvé
                </Typography>
                <Button
                  variant="contained"
                  startIcon={<AutoIcon />}
                  onClick={() => setAutoGeneratorOpen(true)}
                  sx={{ mt: 2 }}
                >
                  Générer Automatiquement
                </Button>
              </Box>
            )}
          </>
        )}

        {view === 'equipment' && (
          <EquipmentManager />
        )}
      </Paper>

      {/* Auto Schedule Generator Modal */}
      <AutoScheduleGeneratorModal
        open={autoGeneratorOpen}
        onClose={() => setAutoGeneratorOpen(false)}
        onGenerated={handleAutoGenerated}
      />

      {/* Create Session Modal */}
      <SessionCreateModal
        open={createModalOpen}
        onClose={() => {
          setCreateModalOpen(false);
          setPrefilledData(null);
        }}
        onSuccess={handleCreateSuccess}
        prefilledData={prefilledData}
        selectedGroup={selectedGroup}
      />

      {/* Edit Session Modal */}
      {selectedSession && (
        <SessionEditModal
          open={editModalOpen}
          onClose={() => {
            setEditModalOpen(false);
            setSelectedSession(null);
          }}
          onSuccess={handleEditSuccess}
          onDelete={handleDeleteSuccess}
          session={selectedSession}
        />
      )}

      {/* Floating Action Button */}
      {selectedGroup && (
        <Fade in={true}>
          <Fab
            color="primary"
            aria-label="add"
            onClick={() => setCreateModalOpen(true)}
            sx={{
              position: 'fixed',
              bottom: 32,
              right: 32,
              width: 72,
              height: 72,
              boxShadow: 6,
              '&:hover': {
                boxShadow: 12,
                transform: 'scale(1.1)'
              },
              transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
              animation: 'pulse 2s infinite',
              '@keyframes pulse': {
                '0%, 100%': {
                  boxShadow: '0 4px 6px rgba(25, 118, 210, 0.4)'
                },
                '50%': {
                  boxShadow: '0 8px 16px rgba(25, 118, 210, 0.6)'
                }
              }
            }}
          >
            <AddIcon sx={{ fontSize: 32 }} />
          </Fab>
        </Fade>
      )}
    </Container>
  );
}

export default ScheduleManagement;
