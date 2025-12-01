import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Alert,
  CircularProgress,
  Box,
  Typography,
  Grid,
  Chip,
  Divider,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  FormHelperText,
  IconButton,
  Paper,
  Stack
} from '@mui/material';
import { 
  Delete as DeleteIcon, 
  Edit as EditIcon,
  Save as SaveIcon,
  Close as CloseIcon 
} from '@mui/icons-material';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const SESSION_TYPE_COLORS = {
  Cours: '#1976d2',
  TD: '#2e7d32',
  TP: '#ed6c02',
  Examen: '#d32f2f',
  Soutenance: '#9c27b0'
};

const DAYS = [
  { value: 1, label: 'Lundi' },
  { value: 2, label: 'Mardi' },
  { value: 3, label: 'Mercredi' },
  { value: 4, label: 'Jeudi' },
  { value: 5, label: 'Vendredi' },
  { value: 6, label: 'Samedi' }
];

const TIME_SLOTS = [
  { value: '08:30', label: 'S1: 08:30-10:00', end: '10:00' },
  { value: '10:10', label: 'S2: 10:10-11:40', end: '11:40' },
  { value: '11:50', label: 'S3: 11:50-13:20', end: '13:20' },
  { value: '14:30', label: 'S4: 14:30-16:00', end: '16:00' },
  { value: '16:10', label: 'S5: 16:10-17:40', end: '17:40' }
];

function SessionEditModal({ open, onClose, onSuccess, onDelete, session }) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [loadingData, setLoadingData] = useState(false);
  const [rooms, setRooms] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [groups, setGroups] = useState([]);
  const [editForm, setEditForm] = useState({
    subject_id: '',
    teacher_id: '',
    group_id: '',
    start_time: '',
    end_time: '',
    day_of_week: '',
    room_id: '',
    session_type: 'Cours',
    notes: '',
    week_type: 'all'
  });

  useEffect(() => {
    if (editMode && session) {
      const loadData = async () => {
        setLoadingData(true);
        await loadAllData();
        // Format times from HH:MM:SS to HH:MM
        const formatTimeForSelect = (time) => {
          if (!time) return '';
          return time.substring(0, 5); // Get HH:MM from HH:MM:SS
        };
        setEditForm({
          subject_id: session.subject_id || '',
          teacher_id: session.teacher_id || '',
          group_id: session.group_id || '',
          start_time: formatTimeForSelect(session.start_time),
          end_time: formatTimeForSelect(session.end_time),
          day_of_week: session.day_of_week || '',
          room_id: session.room_id || '',
          session_type: session.session_type || 'Cours',
          notes: session.notes || '',
          week_type: session.week_type || 'all'
        });
        setLoadingData(false);
      };
      loadData();
    }
  }, [editMode, session]);

  const loadAllData = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const config = { headers: { 'Authorization': `Bearer ${token}` } };
      
      // Calculate current semester (same as create modal)
      const now = new Date();
      const month = now.getMonth() + 1;
      const currentSemester = (month >= 9 || month <= 1) ? 1 : 2;
      
      // Load rooms and groups in parallel
      const [roomsRes, groupsRes] = await Promise.all([
        axios.get(`${API_URL}/api/salles`, config),
        axios.get(`${API_URL}/api/groupes`, config)
      ]);
      
      setRooms(roomsRes.data || []);
      setGroups(groupsRes.data || []);
      
      // Load subjects for the session's group (like create modal)
      if (session.group_id) {
        const subjectsRes = await axios.get(
          `${API_URL}/api/schedules/admin/groups/${session.group_id}/subjects?semester=${currentSemester}`,
          config
        );
        setSubjects(subjectsRes.data || []);
      }
      
      // Load teachers for the session's subject (like create modal)
      if (session.subject_id) {
        const teachersRes = await axios.get(
          `${API_URL}/api/schedules/admin/subjects/${session.subject_id}/teachers`,
          config
        );
        setTeachers(teachersRes.data || []);
      }
      
      console.log('Loaded data:', {
        rooms: roomsRes.data?.length,
        groups: groupsRes.data?.length,
        subjects: subjectsRes.data?.length || 0,
        teachers: teachersRes.data?.length || 0
      });
    } catch (error) {
      console.error('Error loading data:', error);
      setError('Erreur lors du chargement des données');
    }
  };



  const handleTimeSlotChange = (startTime) => {
    const slot = TIME_SLOTS.find(s => s.value === startTime);
    if (slot) {
      setEditForm(prev => ({
        ...prev,
        start_time: slot.value,
        end_time: slot.end
      }));
    }
  };

  const formatTime = (time) => {
    if (!time) return '';
    return time.substring(0, 5);
  };

  const getDayName = (dayOfWeek) => {
    const days = ['', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
    return days[dayOfWeek] || '';
  };

  const handleDelete = async () => {
    setLoading(true);
    setError(null);

    try {
      const userId = localStorage.getItem('userId');
      const token = localStorage.getItem('accessToken');
      await axios.delete(`${API_URL}/api/schedules/admin/sessions/${session.id}`, {
        headers: { 'Authorization': `Bearer ${token}` },
        data: { deleted_by: userId }
      });
      onDelete();
    } catch (error) {
      console.error('Delete session error:', error);
      setError(error.response?.data?.message || 'Failed to delete session');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdate = async () => {
    setLoading(true);
    setError(null);

    try {
      const userId = localStorage.getItem('userId');
      const token = localStorage.getItem('accessToken');
      
      // Prepare update payload - only send fields that exist in backend
      const updatePayload = {
        subject_id: editForm.subject_id,
        teacher_id: editForm.teacher_id,
        room_id: editForm.room_id || null,
        group_id: editForm.group_id,
        day_of_week: editForm.day_of_week,
        start_time: editForm.start_time,
        end_time: editForm.end_time,
        session_type: editForm.session_type,
        week_type: editForm.week_type || 'all',
        notes: editForm.notes || '',
        changed_by: userId  // Backend expects 'changed_by' not 'modified_by'
      };
      
      await axios.put(
        `${API_URL}/api/schedules/admin/sessions/${session.id}`,
        updatePayload,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );
      setEditMode(false);
      if (onSuccess) onSuccess();
    } catch (error) {
      console.error('Update session error:', error);
      setError(error.response?.data?.message || 'Failed to update session');
    } finally {
      setLoading(false);
    }
  };

  if (!session) return null;

  return (
    <Dialog open={open} onClose={onClose} maxWidth={editMode ? "md" : "sm"} fullWidth>
      <DialogTitle>
        {editMode ? '✏️ Modifier la séance' : 'Détails de la séance'}
        {!editMode && (
          <Chip
            label={session.session_type}
            size="small"
            sx={{
              ml: 2,
              bgcolor: SESSION_TYPE_COLORS[session.session_type],
              color: 'white'
            }}
          />
        )}
      </DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {success && (
            <Alert severity="success" sx={{ mb: 2 }}>
              Séance mise à jour avec succès!
            </Alert>
          )}

          {confirmDelete && (
            <Alert severity="warning" sx={{ mb: 2 }}>
              <Typography variant="body2" fontWeight="bold" gutterBottom>
                Êtes-vous sûr de vouloir supprimer cette séance ?
              </Typography>
              <Typography variant="caption">
                Cette action affectera {session.group_name} et sera enregistrée dans l'historique.
              </Typography>
              <Box sx={{ mt: 2, display: 'flex', gap: 1 }}>
                <Button
                  size="small"
                  variant="contained"
                  color="error"
                  onClick={handleDelete}
                  disabled={loading}
                >
                  {loading ? <CircularProgress size={20} /> : 'Confirmer'}
                </Button>
                <Button size="small" onClick={() => setConfirmDelete(false)}>
                  Annuler
                </Button>
              </Box>
            </Alert>
          )}

          <Grid container spacing={2}>
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="text.secondary">
                Cours
              </Typography>
              <Typography variant="body1" fontWeight="bold">
                {session.course_name}
              </Typography>
              {session.subject_name && (
                <Typography variant="body2" color="text.secondary">
                  Module: {session.subject_name}
                </Typography>
              )}
            </Grid>

            <Grid item xs={12}>
              <Divider />
            </Grid>

            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary">
                Enseignant
              </Typography>
              <Typography variant="body1">👨‍🏫 {session.teacher_name}</Typography>
              {session.teacher_email && (
                <Typography variant="caption" color="text.secondary">
                  {session.teacher_email}
                </Typography>
              )}
            </Grid>

            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary">
                Groupe
              </Typography>
              <Typography variant="body1">👥 {session.group_name}</Typography>
              <Typography variant="caption" color="text.secondary">
                {session.program_name}
              </Typography>
            </Grid>

            <Grid item xs={12}>
              <Divider />
            </Grid>

            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary">
                Jour
              </Typography>
              <Typography variant="body1">{getDayName(session.day_of_week)}</Typography>
            </Grid>

            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary">
                Horaire
              </Typography>
              <Typography variant="body1">
                🕐 {formatTime(session.start_time)} - {formatTime(session.end_time)}
              </Typography>
            </Grid>

            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary">
                Salle
              </Typography>
              <Typography variant="body1">
                {session.room_name ? (
                  <>
                    🏛️ {session.room_name}
                    {session.building && (
                      <Typography variant="caption" display="block" color="text.secondary">
                        {session.building} - Étage {session.floor}
                      </Typography>
                    )}
                  </>
                ) : (
                  <Typography variant="caption" color="text.secondary">
                    Non assignée
                  </Typography>
                )}
              </Typography>
            </Grid>

            <Grid item xs={6}>
              <Typography variant="subtitle2" color="text.secondary">
                Semaines
              </Typography>
              <Typography variant="body1">
                {session.week_type === 'all'
                  ? 'Toutes les semaines'
                  : session.week_type === 'odd'
                  ? 'Semaines impaires'
                  : 'Semaines paires'}
              </Typography>
            </Grid>

            {editMode ? (
              <>
                <Grid item xs={12}>
                  <Divider sx={{ my: 2 }} />
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                    <Typography variant="h6" fontWeight="bold" color="primary">
                      ✏️ Modification de la Séance
                    </Typography>
                  </Box>
                </Grid>

                {loadingData && (
                  <Grid item xs={12}>
                    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', py: 3 }}>
                      <CircularProgress />
                      <Typography sx={{ ml: 2 }}>Chargement des données...</Typography>
                    </Box>
                  </Grid>
                )}

                {!loadingData && (
                <>
                {/* Module & Type Section */}
                <Grid item xs={12}>
                  <Box sx={{ 
                    border: '2px solid #2196f3', 
                    borderRadius: 2, 
                    p: 2,
                    bgcolor: '#f5f9ff'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Typography variant="subtitle1" fontWeight="600" color="primary">
                        ℹ️ Module & Type
                      </Typography>
                    </Box>
                    <Grid container spacing={2}>
                      <Grid item xs={12}>
                        <FormControl fullWidth required>
                          <InputLabel>Matière</InputLabel>
                          <Select
                            value={editForm.subject_id}
                            label="Matière"
                            onChange={(e) => setEditForm({ ...editForm, subject_id: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            {subjects.length === 0 ? (
                              <MenuItem disabled>Aucune matière disponible</MenuItem>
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
                      <Grid item xs={12}>
                        <FormControl fullWidth required>
                          <InputLabel>Type</InputLabel>
                          <Select
                            value={editForm.session_type}
                            label="Type"
                            onChange={(e) => setEditForm({ ...editForm, session_type: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            {['Cours', 'TD', 'TP', 'Examen', 'Soutenance'].map((type) => (
                              <MenuItem key={type} value={type}>
                                {type}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                    </Grid>
                  </Box>
                </Grid>

                {/* Enseignant & Salle Section */}
                <Grid item xs={12}>
                  <Box sx={{ 
                    border: '2px solid #4caf50', 
                    borderRadius: 2, 
                    p: 2,
                    bgcolor: '#f1f8f4'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Typography variant="subtitle1" fontWeight="600" sx={{ color: '#2e7d32' }}>
                        👨‍🏫 Enseignant & Salle
                      </Typography>
                    </Box>
                    <Grid container spacing={2}>
                      <Grid item xs={12}>
                        <FormControl fullWidth required>
                          <InputLabel>Enseignant</InputLabel>
                          <Select
                            value={editForm.teacher_id}
                            label="Enseignant"
                            onChange={(e) => setEditForm({ ...editForm, teacher_id: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            {teachers.length === 0 ? (
                              <MenuItem disabled>Aucun enseignant disponible</MenuItem>
                            ) : (
                              teachers.map((teacher) => (
                                <MenuItem key={teacher.id || teacher.user_id} value={teacher.user_id}>
                                  {teacher.name || `${teacher.first_name} ${teacher.last_name}`}
                                  {teacher.is_primary && ' ⭐ (Principal)'}
                                </MenuItem>
                              ))
                            )}
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid item xs={12}>
                        <FormControl fullWidth>
                          <InputLabel>Salle</InputLabel>
                          <Select
                            value={editForm.room_id}
                            label="Salle"
                            onChange={(e) => setEditForm({ ...editForm, room_id: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            <MenuItem value="">
                              <em>Non assignée</em>
                            </MenuItem>
                            {rooms.map((room) => (
                              <MenuItem key={room.id} value={room.id}>
                                {room.name} - {room.building} (Cap: {room.capacity})
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                    </Grid>
                  </Box>
                </Grid>

                {/* Horaire Section */}
                <Grid item xs={12}>
                  <Box sx={{ 
                    border: '2px solid #ff9800', 
                    borderRadius: 2, 
                    p: 2,
                    bgcolor: '#fff8f0'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Typography variant="subtitle1" fontWeight="600" sx={{ color: '#e65100' }}>
                        🕐 Horaire
                      </Typography>
                    </Box>
                    <Grid container spacing={2}>
                      <Grid item xs={12}>
                        <FormControl fullWidth required>
                          <InputLabel>Jour</InputLabel>
                          <Select
                            value={editForm.day_of_week}
                            label="Jour"
                            onChange={(e) => setEditForm({ ...editForm, day_of_week: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            {DAYS.map(day => (
                              <MenuItem key={day.value} value={day.value}>
                                {day.label}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid item xs={12}>
                        <FormControl fullWidth required>
                          <InputLabel>Créneau Horaire</InputLabel>
                          <Select
                            value={editForm.start_time}
                            label="Créneau Horaire"
                            onChange={(e) => handleTimeSlotChange(e.target.value)}
                            sx={{ bgcolor: 'white' }}
                          >
                            {TIME_SLOTS.map(slot => (
                              <MenuItem key={slot.value} value={slot.value}>
                                {slot.label}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid item xs={12}>
                        <FormControl fullWidth required>
                          <InputLabel>Groupe</InputLabel>
                          <Select
                            value={editForm.group_id}
                            label="Groupe"
                            onChange={(e) => setEditForm({ ...editForm, group_id: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            {groups.map((group) => (
                              <MenuItem key={group.id} value={group.id}>
                                {group.name}
                              </MenuItem>
                            ))}
                          </Select>
                        </FormControl>
                      </Grid>
                    </Grid>
                  </Box>
                </Grid>

                {/* Notes Section */}
                <Grid item xs={12}>
                  <Box sx={{ 
                    border: '2px solid #9c27b0', 
                    borderRadius: 2, 
                    p: 2,
                    bgcolor: '#f9f5fb'
                  }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 2 }}>
                      <Typography variant="subtitle1" fontWeight="600" sx={{ color: '#7b1fa2' }}>
                        📝 Notes
                      </Typography>
                    </Box>
                    <Grid container spacing={2}>
                      <Grid item xs={12}>
                        <FormControl fullWidth>
                          <InputLabel>Type de Semaine</InputLabel>
                          <Select
                            value={editForm.week_type}
                            label="Type de Semaine"
                            onChange={(e) => setEditForm({ ...editForm, week_type: e.target.value })}
                            sx={{ bgcolor: 'white' }}
                          >
                            <MenuItem value="all">Toutes les semaines</MenuItem>
                            <MenuItem value="odd">Semaines impaires (1, 3, 5...)</MenuItem>
                            <MenuItem value="even">Semaines paires (2, 4, 6...)</MenuItem>
                          </Select>
                        </FormControl>
                      </Grid>
                      <Grid item xs={12}>
                        <TextField
                          fullWidth
                          multiline
                          rows={2}
                          label="Notes (optionnel)"
                          value={editForm.notes}
                          onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                          placeholder="Remarques..."
                          sx={{ bgcolor: 'white' }}
                        />
                      </Grid>
                    </Grid>
                  </Box>
                </Grid>
                </>
                )}
              </>
            ) : (
              <>
                {session.notes && (
                  <Grid item xs={12}>
                    <Typography variant="subtitle2" color="text.secondary">
                      Notes
                    </Typography>
                    <Typography variant="body2">{session.notes}</Typography>
                  </Grid>
                )}
              </>
            )}

            <Grid item xs={12}>
              <Divider />
            </Grid>

            <Grid item xs={12}>
              <Typography variant="caption" color="text.secondary">
                Créé le: {new Date(session.created_at).toLocaleString('fr-FR')}
              </Typography>
              {session.updated_at !== session.created_at && (
                <Typography variant="caption" color="text.secondary" display="block">
                  Modifié le: {new Date(session.updated_at).toLocaleString('fr-FR')}
                </Typography>
              )}
            </Grid>
          </Grid>
        </Box>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 2, gap: 1 }}>
        {!editMode ? (
          <>
            <Button 
              onClick={onClose}
              startIcon={<CloseIcon />}
            >
              Fermer
            </Button>
            <Box sx={{ flex: 1 }} />
            <Button
              startIcon={<DeleteIcon />}
              color="error"
              variant="outlined"
              onClick={() => setConfirmDelete(true)}
              disabled={loading || confirmDelete}
            >
              Supprimer
            </Button>
            <Button
              startIcon={<EditIcon />}
              variant="contained"
              color="primary"
              onClick={() => setEditMode(true)}
              sx={{ px: 3 }}
            >
              Modifier
            </Button>
          </>
        ) : (
          <>
            <Button 
              onClick={() => {
                setEditMode(false);
                setError(null);
              }} 
              disabled={loading}
              startIcon={<CloseIcon />}
            >
              Annuler
            </Button>
            <Box sx={{ flex: 1 }} />
            <Button
              variant="contained"
              color="primary"
              onClick={handleUpdate}
              disabled={loading || !editForm.day_of_week || !editForm.start_time}
              startIcon={loading ? <CircularProgress size={20} /> : <SaveIcon />}
              sx={{ px: 4, fontWeight: 'bold' }}
            >
              {loading ? 'Enregistrement...' : 'Enregistrer'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default SessionEditModal;
