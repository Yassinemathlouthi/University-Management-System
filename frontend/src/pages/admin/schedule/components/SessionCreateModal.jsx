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
  RadioGroup,
  FormControlLabel,
  Radio,
  Chip
} from '@mui/material';
import { Warning as WarningIcon, CheckCircle as CheckIcon } from '@mui/icons-material';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const DAYS = [
  { value: 1, label: 'Lundi' },
  { value: 2, label: 'Mardi' },
  { value: 3, label: 'Mercredi' },
  { value: 4, label: 'Jeudi' },
  { value: 5, label: 'Vendredi' },
  { value: 6, label: 'Samedi' }
];

function SessionCreateModal({ open, onClose, onSuccess, prefilledData, selectedGroup }) {
  const [loading, setLoading] = useState(false);
  const [validating, setValidating] = useState(false);
  const [error, setError] = useState(null);
  const [validation, setValidation] = useState(null);

  // Form data
  const [formData, setFormData] = useState({
    schedule_id: '',
    course_id: '',
    subject_id: '',
    teacher_id: '',
    room_id: '',
    group_id: selectedGroup || '',
    day_of_week: '',
    start_time: '',
    end_time: '',
    session_type: 'Cours',
    week_type: 'all',
    notes: ''
  });

  // Dropdown options
  const [schedules, setSchedules] = useState([]);
  const [courses, setCourses] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [rooms, setRooms] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);

  useEffect(() => {
    if (open) {
      loadData();
      if (prefilledData) {
        setFormData((prev) => ({ ...prev, ...prefilledData }));
      }
    }
  }, [open, prefilledData]);

  useEffect(() => {
    // Validate when critical fields change
    const { teacher_id, room_id, group_id, day_of_week, start_time, end_time } = formData;
    if (teacher_id && group_id && day_of_week && start_time && end_time) {
      validateSession();
    }
  }, [formData.teacher_id, formData.room_id, formData.group_id, formData.day_of_week, formData.start_time, formData.end_time]);

  const loadData = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const config = { headers: { 'Authorization': `Bearer ${token}` } };
      const [schedulesRes, coursesRes, teachersRes, roomsRes, timeSlotsRes] = await Promise.all([
        axios.get(`${API_URL}/api/schedules`, config),
        axios.get(`${API_URL}/api/courses`, config),
        axios.get(`${API_URL}/api/users?role=teacher`, config),
        axios.get(`${API_URL}/api/salles`, config),
        axios.get(`${API_URL}/api/schedules/admin/time-slots`, config)
      ]);

      setSchedules(schedulesRes.data);
      setCourses(coursesRes.data);
      setTeachers(teachersRes.data);
      setRooms(roomsRes.data);
      setTimeSlots(timeSlotsRes.data.map(item => item.slot));
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Failed to load form data');
    }
  };

  const loadSubjects = async (courseId) => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/subjects?course=${courseId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setSubjects(response.data);
    } catch (error) {
      console.error('Error loading subjects:', error);
    }
  };

  useEffect(() => {
    if (formData.course_id) {
      loadSubjects(formData.course_id);
    }
  }, [formData.course_id]);

  const validateSession = async () => {
    setValidating(true);
    try {
      const { day_of_week, teacher_id, room_id, group_id, start_time, end_time } = formData;
      const params = new URLSearchParams({
        day: day_of_week,
        teacher_id,
        group_id
      });
      if (room_id) params.append('room_id', room_id);

      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/available-slots?${params}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      
      // Find validation for selected time slot
      const slotValidation = response.data.find(
        item => item.slot.start_time === start_time && item.slot.end_time === end_time
      );
      
      setValidation(slotValidation || null);
    } catch (error) {
      console.error('Validation error:', error);
    } finally {
      setValidating(false);
    }
  };

  const handleChange = (field, value) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const handleTimeSlotChange = (slotId) => {
    const slot = timeSlots.find(s => s.id === slotId);
    if (slot) {
      setFormData((prev) => ({
        ...prev,
        start_time: slot.start_time,
        end_time: slot.end_time
      }));
    }
  };

  const handleSubmit = async () => {
    setLoading(true);
    setError(null);

    try {
      const userId = localStorage.getItem('userId');
      const token = localStorage.getItem('accessToken');
      const payload = {
        ...formData,
        created_by: userId
      };

      await axios.post(`${API_URL}/api/schedules/admin/sessions`, payload, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      onSuccess();
    } catch (error) {
      console.error('Create session error:', error);
      if (error.response?.data) {
        setError(error.response.data.message || 'Failed to create session');
        if (error.response.data.conflicts) {
          setValidation({
            available: false,
            conflicts: error.response.data.conflicts,
            issues: error.response.data.validationErrors
          });
        }
      } else {
        setError('Failed to create session');
      }
    } finally {
      setLoading(false);
    }
  };

  const hasConflicts = validation && !validation.available;

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Créer une nouvelle séance</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {/* Validation Results */}
          {validating && (
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
              <CircularProgress size={20} />
              <Typography variant="body2">Vérification des conflits...</Typography>
            </Box>
          )}

          {validation && !validating && (
            <Alert
              severity={validation.available ? 'success' : 'error'}
              icon={validation.available ? <CheckIcon /> : <WarningIcon />}
              sx={{ mb: 2 }}
            >
              {validation.available ? (
                'Aucun conflit détecté'
              ) : (
                <Box>
                  <Typography variant="body2" fontWeight="bold">Conflits détectés:</Typography>
                  {validation.conflicts?.map((conflict, idx) => (
                    <Typography key={idx} variant="caption" display="block">
                      • {conflict.details}
                    </Typography>
                  ))}
                  {validation.issues?.map((issue, idx) => (
                    <Typography key={idx} variant="caption" display="block">
                      • {issue}
                    </Typography>
                  ))}
                </Box>
              )}
            </Alert>
          )}

          <Grid container spacing={2}>
            {/* Schedule */}
            <Grid item xs={12}>
              <FormControl fullWidth required>
                <InputLabel>Planning</InputLabel>
                <Select
                  value={formData.schedule_id}
                  label="Planning"
                  onChange={(e) => handleChange('schedule_id', e.target.value)}
                >
                  {schedules.map((schedule) => (
                    <MenuItem key={schedule.id} value={schedule.id}>
                      {schedule.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Course */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required>
                <InputLabel>Cours</InputLabel>
                <Select
                  value={formData.course_id}
                  label="Cours"
                  onChange={(e) => handleChange('course_id', e.target.value)}
                >
                  {courses.map((course) => (
                    <MenuItem key={course.id} value={course.id}>
                      {course.code} - {course.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Subject */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Module/Matière</InputLabel>
                <Select
                  value={formData.subject_id}
                  label="Module/Matière"
                  onChange={(e) => handleChange('subject_id', e.target.value)}
                  disabled={!formData.course_id}
                >
                  {subjects.map((subject) => (
                    <MenuItem key={subject.id} value={subject.id}>
                      {subject.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Teacher */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required>
                <InputLabel>Enseignant</InputLabel>
                <Select
                  value={formData.teacher_id}
                  label="Enseignant"
                  onChange={(e) => handleChange('teacher_id', e.target.value)}
                >
                  {teachers.map((teacher) => (
                    <MenuItem key={teacher.id} value={teacher.id}>
                      {teacher.first_name} {teacher.last_name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Room */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>Salle</InputLabel>
                <Select
                  value={formData.room_id}
                  label="Salle"
                  onChange={(e) => handleChange('room_id', e.target.value)}
                >
                  <MenuItem value="">
                    <em>Aucune (à définir)</em>
                  </MenuItem>
                  {rooms.map((room) => (
                    <MenuItem key={room.id} value={room.id}>
                      {room.name} - {room.building} (Cap: {room.capacity})
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            {/* Day of Week */}
            <Grid item xs={12} md={6}>
              <FormControl fullWidth required>
                <InputLabel>Jour</InputLabel>
                <Select
                  value={formData.day_of_week}
                  label="Jour"
                  onChange={(e) => handleChange('day_of_week', e.target.value)}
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
              <FormControl fullWidth required>
                <InputLabel>Créneau horaire</InputLabel>
                <Select
                  value={timeSlots.find(s => s.start_time === formData.start_time)?.id || ''}
                  label="Créneau horaire"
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

            {/* Session Type */}
            <Grid item xs={12} md={6}>
              <FormControl component="fieldset" required>
                <Typography variant="body2" gutterBottom>Type de séance</Typography>
                <RadioGroup
                  row
                  value={formData.session_type}
                  onChange={(e) => handleChange('session_type', e.target.value)}
                >
                  <FormControlLabel value="Cours" control={<Radio />} label="Cours" />
                  <FormControlLabel value="TD" control={<Radio />} label="TD" />
                  <FormControlLabel value="TP" control={<Radio />} label="TP" />
                </RadioGroup>
              </FormControl>
            </Grid>

            {/* Week Type */}
            <Grid item xs={12} md={6}>
              <FormControl component="fieldset">
                <Typography variant="body2" gutterBottom>Semaines</Typography>
                <RadioGroup
                  row
                  value={formData.week_type}
                  onChange={(e) => handleChange('week_type', e.target.value)}
                >
                  <FormControlLabel value="all" control={<Radio />} label="Toutes" />
                  <FormControlLabel value="odd" control={<Radio />} label="Impaires" />
                  <FormControlLabel value="even" control={<Radio />} label="Paires" />
                </RadioGroup>
              </FormControl>
            </Grid>

            {/* Notes */}
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={2}
                label="Notes"
                value={formData.notes}
                onChange={(e) => handleChange('notes', e.target.value)}
              />
            </Grid>
          </Grid>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Annuler</Button>
        <Button
          onClick={handleSubmit}
          variant="contained"
          disabled={loading || hasConflicts || !formData.schedule_id || !formData.course_id || !formData.teacher_id || !formData.group_id || !formData.day_of_week || !formData.start_time}
        >
          {loading ? <CircularProgress size={24} /> : 'Créer'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export default SessionCreateModal;
