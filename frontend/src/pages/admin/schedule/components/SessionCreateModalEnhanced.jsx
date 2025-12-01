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
  Typography,
  Chip,
  Tooltip,
  ListItemText,
  ListItemIcon
} from '@mui/material';
import {
  Warning as WarningIcon,
  CheckCircle as CheckIcon,
  Person as PersonIcon,
  Room as RoomIcon,
  School as SchoolIcon,
  EventBusy as ConflictIcon,
  Videocam as ProjectorIcon,
  AcUnit as AcIcon,
  Computer as ComputerIcon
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

function SessionCreateModal({ open, onClose, onSuccess, prefilledData, selectedGroup }) {
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState(null);
  const [conflicts, setConflicts] = useState([]);

  // Form data
  const [formData, setFormData] = useState({
    course_id: '',
    subject_id: '',
    teacher_id: '',
    room_id: '',
    group_id: selectedGroup || '',
    day_of_week: '',
    time_slot_id: '',
    start_time: '',
    end_time: '',
    session_type: 'Cours',
    week_type: 'all',
    notes: ''
  });

  // Dropdown options
  const [subjects, setSubjects] = useState([]);
  const [availableTeachers, setAvailableTeachers] = useState([]);
  const [availableRooms, setAvailableRooms] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [allTeachers, setAllTeachers] = useState([]);
  const [allRooms, setAllRooms] = useState([]);

  useEffect(() => {
    if (open) {
      loadInitialData();
      if (prefilledData) {
        setFormData((prev) => ({ ...prev, ...prefilledData }));
      }
    } else {
      // Reset on close
      setFormData({
        course_id: '',
        subject_id: '',
        teacher_id: '',
        room_id: '',
        group_id: selectedGroup || '',
        day_of_week: '',
        time_slot_id: '',
        start_time: '',
        end_time: '',
        session_type: 'Cours',
        week_type: 'all',
        notes: ''
      });
      setConflicts([]);
      setError(null);
    }
  }, [open, prefilledData, selectedGroup]);

  // Load available teachers when subject, day, and time are selected
  useEffect(() => {
    if (formData.subject_id && formData.day_of_week && formData.start_time && formData.end_time) {
      loadAvailableTeachers();
    }
  }, [formData.subject_id, formData.day_of_week, formData.start_time, formData.end_time]);

  // Load available rooms when session type, day, and time are selected
  useEffect(() => {
    if (formData.session_type && formData.day_of_week && formData.start_time && formData.end_time) {
      loadAvailableRooms();
    }
  }, [formData.session_type, formData.day_of_week, formData.start_time, formData.end_time, formData.group_id]);

  // Validate when all critical fields are filled
  useEffect(() => {
    const { teacher_id, room_id, group_id, day_of_week, start_time, end_time } = formData;
    if (teacher_id && room_id && group_id && day_of_week && start_time && end_time) {
      validateSession();
    } else {
      setConflicts([]);
    }
  }, [formData.teacher_id, formData.room_id, formData.group_id, formData.day_of_week, formData.start_time, formData.end_time]);

  const loadInitialData = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const config = { headers: { 'Authorization': `Bearer ${token}` } };
      
      const [subjectsRes, teachersRes, roomsRes, timeSlotsRes] = await Promise.all([
        axios.get(`${API_URL}/api/schedules/admin/subjects`, config),
        axios.get(`${API_URL}/api/schedules/admin/teachers`, config),
        axios.get(`${API_URL}/api/salles`, config),
        axios.get(`${API_URL}/api/schedules/admin/time-slots`, config)
      ]);

      setSubjects(subjectsRes.data || []);
      setAllTeachers(teachersRes.data || []);
      setAllRooms(roomsRes.data || []);
      setTimeSlots(timeSlotsRes.data || []);
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Erreur lors du chargement des données');
    }
  };

  const loadAvailableTeachers = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const params = new URLSearchParams({
        subject_id: formData.subject_id,
        day_of_week: formData.day_of_week,
        start_time: formData.start_time,
        end_time: formData.end_time
      });

      const response = await axios.get(
        `${API_URL}/api/schedules/admin/available-teachers?${params}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      setAvailableTeachers(response.data || []);
    } catch (error) {
      console.error('Error loading available teachers:', error);
      setAvailableTeachers(allTeachers); // Fallback to all teachers
    }
  };

  const loadAvailableRooms = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const params = new URLSearchParams({
        session_type: formData.session_type,
        day_of_week: formData.day_of_week,
        start_time: formData.start_time,
        end_time: formData.end_time,
        group_id: formData.group_id
      });

      const response = await axios.get(
        `${API_URL}/api/schedules/admin/available-rooms?${params}`,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      setAvailableRooms(response.data || []);
    } catch (error) {
      console.error('Error loading available rooms:', error);
      setAvailableRooms(allRooms); // Fallback to all rooms
    }
  };

  const validateSession = async () => {
    setValidating(true);
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.post(
        `${API_URL}/api/schedules/admin/validate`,
        formData,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      if (response.data.valid) {
        setConflicts([]);
      } else {
        setConflicts(response.data.conflicts || []);
      }
    } catch (error) {
      console.error('Validation error:', error);
      setConflicts([]);
    } finally {
      setValidating(false);
    }
  };

  const handleTimeSlotChange = (timeSlotId) => {
    const slot = timeSlots.find(ts => ts.id === timeSlotId);
    if (slot) {
      setFormData((prev) => ({
        ...prev,
        time_slot_id: timeSlotId,
        start_time: slot.start_time,
        end_time: slot.end_time
      }));
    }
  };

  const handleSubmit = async () => {
    if (conflicts.length > 0) {
      setError('Veuillez résoudre tous les conflits avant de créer la séance');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const token = localStorage.getItem('accessToken');
      
      // Create session
      await axios.post(
        `${API_URL}/api/schedules/admin/sessions`,
        formData,
        { headers: { 'Authorization': `Bearer ${token}` } }
      );

      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error creating session:', error);
      setError(error.response?.data?.message || 'Erreur lors de la création de la séance');
    } finally {
      setLoading(false);
    }
  };

  const getEquipmentIcon = (equipmentName) => {
    if (equipmentName?.includes('Projecteur')) return <ProjectorIcon fontSize="small" />;
    if (equipmentName?.includes('Climatiseur')) return <AcIcon fontSize="small" />;
    if (equipmentName?.includes('Ordinateur')) return <ComputerIcon fontSize="small" />;
    return null;
  };

  const isTeacherAvailable = (teacherId) => {
    return availableTeachers.some(t => t.id === teacherId || t.user_id === teacherId);
  };

  const isRoomAvailable = (roomId) => {
    return availableRooms.some(r => r.id === roomId);
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" justifyContent="space-between">
          <Typography variant="h6">📝 Créer une nouvelle séance</Typography>
          {validating && <CircularProgress size={20} />}
        </Box>
      </DialogTitle>

      <DialogContent>
        {error && (
          <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        {conflicts.length > 0 && (
          <Alert severity="warning" icon={<ConflictIcon />} sx={{ mb: 2 }}>
            <Typography variant="body2" fontWeight="bold" gutterBottom>
              ⚠️ Conflits détectés:
            </Typography>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {conflicts.map((conflict, idx) => (
                <li key={idx}>
                  <Typography variant="caption">{conflict.message}</Typography>
                </li>
              ))}
            </ul>
          </Alert>
        )}

        <Grid container spacing={2}>
          {/* Row 1: Subject and Session Type */}
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Matière</InputLabel>
              <Select
                value={formData.subject_id}
                label="Matière"
                onChange={(e) => setFormData({ ...formData, subject_id: e.target.value })}
              >
                {subjects.map((subject) => (
                  <MenuItem key={subject.id} value={subject.id}>
                    <ListItemIcon>
                      <SchoolIcon fontSize="small" />
                    </ListItemIcon>
                    <ListItemText primary={subject.name} secondary={subject.code} />
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Type de séance</InputLabel>
              <Select
                value={formData.session_type}
                label="Type de séance"
                onChange={(e) => setFormData({ ...formData, session_type: e.target.value })}
              >
                {SESSION_TYPES.map((type) => (
                  <MenuItem key={type} value={type}>
                    {type}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          {/* Row 2: Day and Time Slot */}
          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Jour</InputLabel>
              <Select
                value={formData.day_of_week}
                label="Jour"
                onChange={(e) => setFormData({ ...formData, day_of_week: e.target.value })}
              >
                {DAYS.map((day) => (
                  <MenuItem key={day.value} value={day.value}>
                    {day.label}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={6}>
            <FormControl fullWidth required>
              <InputLabel>Horaire</InputLabel>
              <Select
                value={formData.time_slot_id}
                label="Horaire"
                onChange={(e) => handleTimeSlotChange(e.target.value)}
              >
                {timeSlots.map((slot) => (
                  <MenuItem key={slot.id} value={slot.id}>
                    {slot.name} ({slot.start_time?.substring(0, 5)} - {slot.end_time?.substring(0, 5)})
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          {/* Row 3: Teacher (with availability indicator) */}
          <Grid item xs={12}>
            <FormControl fullWidth required>
              <InputLabel>Enseignant</InputLabel>
              <Select
                value={formData.teacher_id}
                label="Enseignant"
                onChange={(e) => setFormData({ ...formData, teacher_id: e.target.value })}
                disabled={!formData.subject_id || !formData.day_of_week || !formData.start_time}
              >
                {(availableTeachers.length > 0 ? availableTeachers : allTeachers).map((teacher) => {
                  const available = isTeacherAvailable(teacher.id || teacher.user_id);
                  return (
                    <MenuItem 
                      key={teacher.id || teacher.user_id} 
                      value={teacher.id || teacher.user_id}
                      sx={{ display: 'flex', justifyContent: 'space-between' }}
                    >
                      <Box display="flex" alignItems="center" gap={1}>
                        <PersonIcon fontSize="small" />
                        <ListItemText 
                          primary={`${teacher.first_name} ${teacher.last_name}`}
                          secondary={teacher.subjects?.map(s => s.name).join(', ')}
                        />
                      </Box>
                      {available ? (
                        <Chip label="Disponible" size="small" color="success" icon={<CheckIcon />} />
                      ) : (
                        <Chip label="Occupé" size="small" color="warning" icon={<ConflictIcon />} />
                      )}
                    </MenuItem>
                  );
                })}
              </Select>
            </FormControl>
          </Grid>

          {/* Row 4: Room (with availability and equipment indicators) */}
          <Grid item xs={12}>
            <FormControl fullWidth required>
              <InputLabel>Salle</InputLabel>
              <Select
                value={formData.room_id}
                label="Salle"
                onChange={(e) => setFormData({ ...formData, room_id: e.target.value })}
                disabled={!formData.session_type || !formData.day_of_week || !formData.start_time}
              >
                {(availableRooms.length > 0 ? availableRooms : allRooms).map((room) => {
                  const available = isRoomAvailable(room.id);
                  return (
                    <MenuItem 
                      key={room.id} 
                      value={room.id}
                      sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                    >
                      <Box display="flex" alignItems="center" gap={1}>
                        <RoomIcon fontSize="small" />
                        <ListItemText 
                          primary={`${room.name || room.code}`}
                          secondary={`Capacité: ${room.capacity || 'N/A'} • ${room.building || ''} ${room.floor ? `Étage ${room.floor}` : ''}`}
                        />
                        <Box display="flex" gap={0.5}>
                          {room.equipment?.map((eq, idx) => (
                            <Tooltip key={idx} title={eq.name}>
                              <Box>{getEquipmentIcon(eq.name)}</Box>
                            </Tooltip>
                          ))}
                        </Box>
                      </Box>
                      {available ? (
                        <Chip label="Libre" size="small" color="success" icon={<CheckIcon />} />
                      ) : (
                        <Chip label="Occupée" size="small" color="warning" icon={<ConflictIcon />} />
                      )}
                    </MenuItem>
                  );
                })}
              </Select>
            </FormControl>
          </Grid>

          {/* Row 5: Notes */}
          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Notes (optionnel)"
              multiline
              rows={2}
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </Grid>
        </Grid>
      </DialogContent>

      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={loading || conflicts.length > 0 || !formData.subject_id || !formData.teacher_id || !formData.room_id}
          startIcon={loading ? <CircularProgress size={20} /> : null}
        >
          {loading ? 'Création...' : 'Créer la séance'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default SessionCreateModal;
