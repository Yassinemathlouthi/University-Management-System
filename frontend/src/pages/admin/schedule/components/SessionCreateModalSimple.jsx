import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Alert,
  CircularProgress,
  Box,
  Typography
} from '@mui/material';
import {
  Save as SaveIcon,
  Close as CloseIcon
} from '@mui/icons-material';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const DAYS = [
  { value: 1, label: 'Lundi' },
  { value: 2, label: 'Mardi' },
  { value: 3, label: 'Mercredi' },
  { value: 4, label: 'Jeudi' },
  { value: 5, label: 'Vendredi' },
  { value: 6, label: 'Samedi' }
];

const SESSION_TYPES = ['Cours', 'TD', 'TP', 'Examen', 'Soutenance'];

function SessionCreateModalSimple({ open, onClose, onSuccess, prefilledData, selectedGroup }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);

  // Calculate current semester (September-January = 1, February-August = 2)
  const getCurrentSemester = () => {
    const now = new Date();
    const month = now.getMonth() + 1; // 1-12
    return (month >= 9 || month <= 1) ? 1 : 2;
  };

  const [selectedSemester, setSelectedSemester] = useState(getCurrentSemester());

  // Form data
  const [formData, setFormData] = useState({
    subject_id: '',
    teacher_id: '',
    room_id: '',
    group_id: selectedGroup || '',
    day_of_week: '',
    time_slot_id: '',
    start_time: '',
    end_time: '',
    session_type: 'Cours',
    notes: ''
  });

  // Dropdown data
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [filteredTeachers, setFilteredTeachers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [filteredRooms, setFilteredRooms] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [groupInfo, setGroupInfo] = useState(null);
  const [loadingTeachers, setLoadingTeachers] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(false);

  // Load initial data
  useEffect(() => {
    if (open) {
      if (prefilledData) {
        setFormData(prev => ({ ...prev, ...prefilledData }));
      }
      if (selectedGroup) {
        setFormData(prev => ({ ...prev, group_id: selectedGroup }));
      }
    }
  }, [open, prefilledData, selectedGroup]);

  // Load subjects when modal opens AND group_id is set
  useEffect(() => {
    if (open && formData.group_id) {
      loadInitialData();
    }
  }, [open, formData.group_id]);

  // Reload subjects when semester changes
  useEffect(() => {
    if (open && formData.group_id) {
      loadInitialData();
      // Clear subject and teacher selection when semester changes
      setFormData(prev => ({ ...prev, subject_id: '', teacher_id: '' }));
    }
  }, [selectedSemester]);

  const loadInitialData = async () => {
    const token = localStorage.getItem('accessToken');
    try {
      // Always require a group to be selected
      if (!formData.group_id) {
        console.warn('No group selected, skipping subject load');
        return;
      }

      // Get subjects for the specific group and semester
      const groupSubjectsRes = await axios.get(
        `${API_URL}/api/schedules/admin/groups/${formData.group_id}/subjects?semester=${selectedSemester}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      setSubjects(groupSubjectsRes.data || []);

      // Get group information (department info for filtering)
      const groupRes = await axios.get(`${API_URL}/api/groupes/${formData.group_id}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setGroupInfo(groupRes.data);

      // Load all rooms initially
      const roomsRes = await axios.get(`${API_URL}/api/salles`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setRooms(roomsRes.data || []);
      setFilteredRooms(roomsRes.data || []);

      // Load time slots
      const timeSlotsRes = await axios.get(`${API_URL}/api/schedules/admin/time-slots`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setTimeSlots(timeSlotsRes.data || []);
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Erreur lors du chargement des données');
    }
  };

  // Load teachers when subject is selected
  useEffect(() => {
    if (formData.subject_id && open) {
      // Clear teacher selection when subject changes
      if (formData.teacher_id) {
        setFormData(prev => ({ ...prev, teacher_id: '' }));
      }
      loadTeachersForSubject(formData.subject_id);
    }
  }, [formData.subject_id, open]);

  // Load suitable rooms when session type or department changes
  useEffect(() => {
    if (open && groupInfo?.department_id) {
      loadSuitableRooms();
    }
  }, [formData.session_type, groupInfo, open]);

  const loadTeachersForSubject = async (subjectId) => {
    setLoadingTeachers(true);
    const token = localStorage.getItem('accessToken');
    try {
      const response = await axios.get(
        `${API_URL}/api/schedules/admin/subjects/${subjectId}/teachers`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      const teachersList = response.data || [];
      setTeachers(teachersList);
      setFilteredTeachers(teachersList);
      
      // Auto-select if only one teacher available (use user_id, not teacher.id)
      if (teachersList.length === 1) {
        handleChange('teacher_id', teachersList[0].user_id);
      }
    } catch (error) {
      console.error('Error loading teachers:', error);
      setError('Erreur lors du chargement des enseignants pour cette matière');
      setTeachers([]);
      setFilteredTeachers([]);
    } finally {
      setLoadingTeachers(false);
    }
  };

  const loadSuitableRooms = async () => {
    setLoadingRooms(true);
    const token = localStorage.getItem('accessToken');
    try {
      const params = new URLSearchParams();
      if (formData.session_type) {
        params.append('sessionType', formData.session_type);
      }
      if (groupInfo?.department_id) {
        params.append('departmentId', groupInfo.department_id);
      }

      const response = await axios.get(
        `${API_URL}/api/schedules/admin/suitable-rooms?${params.toString()}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );
      const roomsList = response.data || [];
      setFilteredRooms(roomsList);

      // Auto-select first room if current selection is invalid
      if (formData.room_id && !roomsList.find(r => r.id === formData.room_id)) {
        handleChange('room_id', '');
      }
    } catch (error) {
      console.error('Error loading suitable rooms:', error);
      setFilteredRooms(rooms); // Fallback to all rooms
    } finally {
      setLoadingRooms(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData(prev => ({ ...prev, [field]: value }));
    setError(null);
  };

  const handleTimeSlotChange = (timeSlotId) => {
    const timeSlot = timeSlots.find(ts => ts.id === timeSlotId);
    if (timeSlot) {
      setFormData(prev => ({
        ...prev,
        time_slot_id: timeSlotId,
        start_time: timeSlot.start_time,
        end_time: timeSlot.end_time
      }));
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('accessToken');
      
      // Validate required fields
      if (!formData.subject_id || !formData.teacher_id || !formData.room_id || 
          !formData.group_id || !formData.day_of_week || !formData.start_time) {
        throw new Error('Veuillez remplir tous les champs obligatoires');
      }

      const sessionData = {
        subject_id: formData.subject_id,
        teacher_id: formData.teacher_id,
        room_id: formData.room_id,
        group_id: formData.group_id,
        day_of_week: parseInt(formData.day_of_week),
        start_time: formData.start_time,
        end_time: formData.end_time,
        session_type: formData.session_type,
        notes: formData.notes || null
      };

      await axios.post(
        `${API_URL}/api/schedules/admin/sessions`,
        sessionData,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      setSuccess(true);
      setTimeout(() => {
        onSuccess();
        handleClose();
      }, 1000);
    } catch (error) {
      console.error('Error creating session:', error);
      
      // Handle conflict errors with detailed messages
      if (error.response?.status === 409 && error.response?.data?.conflicts) {
        const conflicts = error.response.data.conflicts;
        let errorMessage = '⚠️ Conflits détectés :\n\n';
        
        conflicts.forEach((conflict, index) => {
          errorMessage += `${index + 1}. ${conflict.message}\n`;
          if (conflict.details) {
            errorMessage += `   📚 Matière: ${conflict.details.subject}\n`;
            if (conflict.details.teacher) errorMessage += `   👨‍🏫 Enseignant: ${conflict.details.teacher}\n`;
            if (conflict.details.group) errorMessage += `   👥 Groupe: ${conflict.details.group}\n`;
            if (conflict.details.room) errorMessage += `   🏛️ Salle: ${conflict.details.room}\n`;
            errorMessage += `   ⏰ Horaire: ${conflict.details.time}\n`;
            if (conflict.details.session_type) errorMessage += `   📋 Type: ${conflict.details.session_type}\n`;
            errorMessage += `\n`;
          }
        });
        
        errorMessage += `\n💡 ${error.response.data.suggestion || 'Veuillez modifier votre séance'}`;
        setError(errorMessage);
      } else {
        setError(error.response?.data?.message || error.message || 'Erreur lors de la création de la séance');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleClose = () => {
    setFormData({
      subject_id: '',
      teacher_id: '',
      room_id: '',
      group_id: selectedGroup || '',
      day_of_week: '',
      time_slot_id: '',
      start_time: '',
      end_time: '',
      session_type: 'Cours',
      notes: ''
    });
    setError(null);
    setSuccess(false);
    onClose();
  };

  return (
    <Dialog 
      open={open} 
      onClose={handleClose} 
      maxWidth="lg" 
      fullWidth
      PaperProps={{
        sx: { 
          minHeight: '700px',
          borderRadius: 3,
          boxShadow: 24
        }
      }}
    >
      <DialogTitle sx={{ 
        pb: 2, 
        pt: 3,
        borderBottom: '2px solid',
        borderColor: 'primary.main',
        background: 'linear-gradient(135deg, #f5f7fa 0%, #c3cfe2 100%)'
      }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
          <Box sx={{ 
            backgroundColor: 'primary.main', 
            color: 'white', 
            borderRadius: 2, 
            p: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Typography variant="h4">✏️</Typography>
          </Box>
          <Typography variant="h5" fontWeight="bold" color="primary.dark">
            Créer une nouvelle séance
          </Typography>
        </Box>
      </DialogTitle>

      <DialogContent sx={{ pt: 4, pb: 4, px: 4 }}>
        {error && (
          <Alert 
            severity="error" 
            sx={{ mb: 3, whiteSpace: 'pre-line', borderRadius: 2, fontSize: '1rem' }} 
            onClose={() => setError(null)}
          >
            {error}
          </Alert>
        )}

        {success && (
          <Alert severity="success" sx={{ mb: 3, borderRadius: 2, fontSize: '1rem' }}>
            Séance créée avec succès!
          </Alert>
        )}

        {/* Section: Informations Générales */}
        <Box sx={{ 
          mb: 4, 
          p: 3, 
          borderRadius: 2, 
          backgroundColor: 'rgba(25, 118, 210, 0.04)',
          border: '2px solid',
          borderColor: 'primary.main'
        }}>
          <Typography variant="h5" sx={{ 
            mb: 3, 
            fontWeight: 700, 
            color: 'primary.main', 
            display: 'flex', 
            alignItems: 'center', 
            gap: 2,
            fontSize: '1.5rem',
            pb: 2,
            borderBottom: '2px solid',
            borderColor: 'primary.light'
          }}>
            <Box sx={{
              backgroundColor: 'primary.main',
              color: 'white',
              borderRadius: '50%',
              width: 48,
              height: 48,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              boxShadow: 2
            }}>
              📚
            </Box>
            Informations Générales
          </Typography>
          <Grid container spacing={3}>
            {/* Semester Selection */}
            <Grid item xs={12} md={6}>
            <FormControl fullWidth required size="medium">
              <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Semestre *</InputLabel>
              <Select
                value={selectedSemester}
                label="Semestre *"
                onChange={(e) => setSelectedSemester(e.target.value)}
                sx={{ 
                  '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                  minHeight: '64px',
                  borderRadius: 2,
                  '&:hover': {
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }
                }}
              >
                <MenuItem value={1}>Semestre 1 (Septembre - Janvier)</MenuItem>
                <MenuItem value={2}>Semestre 2 (Février - Août)</MenuItem>
              </Select>
            </FormControl>
          </Grid>

            {/* Subject */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required size="medium">
                <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Matière *</InputLabel>
                <Select
                  value={formData.subject_id}
                  label="Matière *"
                  onChange={(e) => handleChange('subject_id', e.target.value)}
                  disabled={!formData.group_id}
                  sx={{ 
                    '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                    minHeight: '64px',
                    borderRadius: 2,
                    '&:hover': {
                      boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                    }
                  }}
                >
                {subjects.length === 0 && formData.group_id ? (
                  <MenuItem disabled>Aucune matière pour ce semestre</MenuItem>
                ) : (
                  subjects.map((subject) => (
                    <MenuItem key={subject.id} value={subject.id}>
                      {subject.code} - {subject.name}
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
          </Grid>

            {/* Session Type */}
            <Grid item xs={12} md={6}>
            <FormControl fullWidth required size="medium">
              <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Type de séance *</InputLabel>
              <Select
                value={formData.session_type}
                label="Type de séance *"
                onChange={(e) => handleChange('session_type', e.target.value)}
                sx={{ 
                  '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                  minHeight: '64px',
                  borderRadius: 2,
                  '&:hover': {
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }
                }}
              >
                {SESSION_TYPES.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          </Grid>
        </Box>

        {/* Section: Enseignant & Salle */}
        <Box sx={{ 
          mb: 4, 
          p: 3, 
          borderRadius: 2, 
          backgroundColor: 'rgba(46, 125, 50, 0.04)',
          border: '2px solid',
          borderColor: 'success.main'
        }}>
          <Typography variant="h5" sx={{ 
            mb: 3, 
            fontWeight: 700, 
            color: 'success.main', 
            display: 'flex', 
            alignItems: 'center', 
            gap: 2,
            fontSize: '1.5rem',
            pb: 2,
            borderBottom: '2px solid',
            borderColor: 'success.light'
          }}>
            <Box sx={{
              backgroundColor: 'success.main',
              color: 'white',
              borderRadius: '50%',
              width: 48,
              height: 48,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              boxShadow: 2
            }}>
              👨‍🏫
            </Box>
            Enseignant & Salle
          </Typography>
          <Grid container spacing={3}>
            {/* Teacher */}
            <Grid item xs={12} md={6}>
            <FormControl fullWidth required size="medium">
              <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Enseignant *</InputLabel>
              <Select
                value={formData.teacher_id}
                label="Enseignant *"
                onChange={(e) => handleChange('teacher_id', e.target.value)}
                disabled={!formData.subject_id || loadingTeachers}
                sx={{ 
                  '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                  minHeight: '64px',
                  borderRadius: 2,
                  '&:hover': {
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }
                }}
              >
                {loadingTeachers ? (
                  <MenuItem disabled>
                    <CircularProgress size={20} sx={{ mr: 1 }} /> Chargement des enseignants...
                  </MenuItem>
                ) : !formData.subject_id ? (
                  <MenuItem disabled>
                    Sélectionnez d'abord une matière
                  </MenuItem>
                ) : filteredTeachers.length === 0 ? (
                  <MenuItem disabled>
                    Aucun enseignant qualifié pour cette matière
                  </MenuItem>
                ) : (
                  filteredTeachers.map((teacher) => (
                    <MenuItem key={teacher.id} value={teacher.user_id}>
                      {teacher.name || `${teacher.first_name} ${teacher.last_name}`}
                      {teacher.is_primary && ' ⭐ (Principal)'}
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
            {filteredTeachers.length > 0 && (
              <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                💡 {filteredTeachers.length} enseignant(s) qualifié(s) pour cette matière
              </Typography>
            )}
          </Grid>

            {/* Room */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required size="medium">
                <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Salle *</InputLabel>
                <Select
                  value={formData.room_id}
                  label="Salle *"
                  onChange={(e) => handleChange('room_id', e.target.value)}
                  disabled={loadingRooms}
                  sx={{ 
                    '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                    minHeight: '64px',
                    borderRadius: 2,
                    '&:hover': {
                      boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                    }
                  }}
                >
                {loadingRooms ? (
                  <MenuItem disabled>
                    <CircularProgress size={20} sx={{ mr: 1 }} /> Chargement des salles...
                  </MenuItem>
                ) : filteredRooms.length === 0 ? (
                  <MenuItem disabled>
                    Aucune salle disponible
                  </MenuItem>
                ) : (
                  filteredRooms.map((room) => (
                    <MenuItem key={room.id} value={room.id}>
                      {room.display_name || `${room.code} - ${room.name} (Cap: ${room.capacity})`}
                    </MenuItem>
                  ))
                )}
              </Select>
            </FormControl>
              {filteredRooms.length > 0 && groupInfo && (
                <Typography variant="caption" color="text.secondary" sx={{ mt: 0.5, display: 'block' }}>
                  🏢 Salles prioritaires du département {groupInfo.department_name || ''}
                </Typography>
              )}
            </Grid>
          </Grid>
        </Box>

        {/* Section: Horaire */}
        <Box sx={{ 
          mb: 4, 
          p: 3, 
          borderRadius: 2, 
          backgroundColor: 'rgba(245, 124, 0, 0.04)',
          border: '2px solid',
          borderColor: 'warning.main'
        }}>
          <Typography variant="h5" sx={{ 
            mb: 3, 
            fontWeight: 700, 
            color: 'warning.main', 
            display: 'flex', 
            alignItems: 'center', 
            gap: 2,
            fontSize: '1.5rem',
            pb: 2,
            borderBottom: '2px solid',
            borderColor: 'warning.light'
          }}>
            <Box sx={{
              backgroundColor: 'warning.main',
              color: 'white',
              borderRadius: '50%',
              width: 48,
              height: 48,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              boxShadow: 2
            }}>
              🕐
            </Box>
            Horaire
          </Typography>
          <Grid container spacing={3}>
            {/* Day */}
            <Grid item xs={12} md={6}>
            <FormControl fullWidth required size="medium">
              <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Jour *</InputLabel>
              <Select
                value={formData.day_of_week}
                label="Jour *"
                onChange={(e) => handleChange('day_of_week', e.target.value)}
                sx={{ 
                  '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                  minHeight: '64px',
                  borderRadius: 2,
                  '&:hover': {
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }
                }}
              >
                {DAYS.map((day) => (
                  <MenuItem key={day.value} value={day.value}>
                    {day.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

            {/* Time Slot */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required size="medium">
                <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Horaire *</InputLabel>
                <Select
                  value={formData.time_slot_id}
                  label="Horaire *"
                  onChange={(e) => handleTimeSlotChange(e.target.value)}
                  sx={{ 
                    '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                    minHeight: '64px',
                    borderRadius: 2,
                    '&:hover': {
                      boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                    }
                  }}
                >
                {timeSlots.map((slot) => (
                  <MenuItem key={slot.id} value={slot.id}>
                    {slot.name} ({slot.start_time?.substring(0, 5)} - {slot.end_time?.substring(0, 5)})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          </Grid>
        </Box>

        {/* Section: Notes */}
        <Box sx={{ 
          p: 3, 
          borderRadius: 2, 
          backgroundColor: 'rgba(156, 39, 176, 0.04)',
          border: '2px solid',
          borderColor: 'secondary.main'
        }}>
          <Typography variant="h5" sx={{ 
            mb: 3, 
            fontWeight: 700, 
            color: 'secondary.main', 
            display: 'flex', 
            alignItems: 'center', 
            gap: 2,
            fontSize: '1.5rem',
            pb: 2,
            borderBottom: '2px solid',
            borderColor: 'secondary.light'
          }}>
            <Box sx={{
              backgroundColor: 'secondary.main',
              color: 'white',
              borderRadius: '50%',
              width: 48,
              height: 48,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.5rem',
              boxShadow: 2
            }}>
              📝
            </Box>
            Notes
          </Typography>
          <TextField
            fullWidth
            label="Notes (optionnel)"
            multiline
            rows={4}
            value={formData.notes}
            onChange={(e) => handleChange('notes', e.target.value)}
            sx={{
              '& .MuiInputBase-root': { 
                fontSize: '1.05rem',
                borderRadius: 2
              },
              '& .MuiOutlinedInput-root:hover': {
                boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
              }
            }}
          />
        </Box>
      </DialogContent>

      <DialogActions sx={{ px: 3, py: 2.5, gap: 2 }}>
        <Button
          onClick={handleClose}
          disabled={loading}
          startIcon={<CloseIcon />}
          size="large"
          sx={{ 
            px: 4,
            py: 1.5,
            fontSize: '1rem',
            minWidth: '140px'
          }}
        >
          Annuler
        </Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={loading || success}
          startIcon={loading ? <CircularProgress size={24} color="inherit" /> : <SaveIcon />}
          size="large"
          sx={{ 
            px: 4,
            py: 1.5,
            fontSize: '1rem',
            minWidth: '180px',
            fontWeight: 'bold'
          }}
        >
          {loading ? 'Création en cours...' : 'Créer la séance'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default SessionCreateModalSimple;
