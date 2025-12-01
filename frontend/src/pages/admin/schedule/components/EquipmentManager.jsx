import React, { useState, useEffect } from 'react';
import axios from 'axios';
import {
  Box,
  Paper,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  TextField,
  Chip,
  Alert,
  CircularProgress,
  Tooltip,
  Grid,
  Fade
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckIcon,
  Cancel as CancelIcon,
  Warning as WarningIcon
} from '@mui/icons-material';
import RoomCard from './RoomCard';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

function EquipmentManager() {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  const [rooms, setRooms] = useState([]);
  const [equipmentTypes, setEquipmentTypes] = useState([]);
  const [selectedRoom, setSelectedRoom] = useState(null);
  const [roomEquipment, setRoomEquipment] = useState([]);
  
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedEquipment, setSelectedEquipment] = useState(null);
  
  const [formData, setFormData] = useState({
    equipment_type_id: '',
    quantity: 1,
    is_functional: true,
    purchase_date: '',
    warranty_expiry: ''
  });

  useEffect(() => {
    loadRooms();
    loadEquipmentTypes();
  }, []);

  useEffect(() => {
    if (selectedRoom) {
      loadRoomEquipment(selectedRoom.id);
    }
  }, [selectedRoom]);

  const loadRooms = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/salles`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setRooms(response.data);
    } catch (error) {
      console.error('Error loading rooms:', error);
      setError('Failed to load rooms');
    }
  };

  const loadEquipmentTypes = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/equipment-types`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setEquipmentTypes(response.data);
    } catch (error) {
      console.error('Error loading equipment types:', error);
    }
  };

  const loadRoomEquipment = async (roomId) => {
    setLoading(true);
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/schedules/admin/rooms/${roomId}/equipment`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setRoomEquipment(response.data);
    } catch (error) {
      console.error('Error loading room equipment:', error);
      setError('Failed to load room equipment');
    } finally {
      setLoading(false);
    }
  };

  const handleAddEquipment = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('accessToken');
      await axios.post(`${API_URL}/api/schedules/admin/rooms/${selectedRoom.id}/equipment`, formData, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setAddModalOpen(false);
      resetForm();
      loadRoomEquipment(selectedRoom.id);
    } catch (error) {
      console.error('Error adding equipment:', error);
      setError(error.response?.data?.message || 'Failed to add equipment');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateEquipment = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('accessToken');
      await axios.put(`${API_URL}/api/schedules/admin/room-equipment/${selectedEquipment.id}`, formData, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setEditModalOpen(false);
      setSelectedEquipment(null);
      resetForm();
      loadRoomEquipment(selectedRoom.id);
    } catch (error) {
      console.error('Error updating equipment:', error);
      setError('Failed to update equipment');
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteEquipment = async (equipmentId) => {
    if (!confirm('Êtes-vous sûr de vouloir retirer cet équipement ?')) return;
    
    setLoading(true);
    try {
      const token = localStorage.getItem('token');
      await axios.delete(`${API_URL}/api/schedules/admin/room-equipment/${equipmentId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      loadRoomEquipment(selectedRoom.id);
    } catch (error) {
      console.error('Error deleting equipment:', error);
      setError('Failed to delete equipment');
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setFormData({
      equipment_type_id: '',
      quantity: 1,
      is_functional: true,
      purchase_date: '',
      warranty_expiry: ''
    });
  };

  const openEditModal = (equipment) => {
    setSelectedEquipment(equipment);
    setFormData({
      equipment_type_id: equipment.equipment_type_id,
      quantity: equipment.quantity,
      is_functional: equipment.is_functional,
      purchase_date: equipment.purchase_date || '',
      warranty_expiry: equipment.warranty_expiry || ''
    });
    setEditModalOpen(true);
  };

  return (
    <Box>
      {/* Room Selection */}
      <Fade in={true}>
        <Box sx={{ mb: 4 }}>
          <Typography variant="h6" gutterBottom sx={{ fontWeight: 600, mb: 2 }}>
            Sélectionnez une Salle
          </Typography>
          <Grid container spacing={2}>
            {rooms.map((room) => {
              const equipCount = roomEquipment.filter(eq => eq.room_id === room.id).length;
              return (
                <Grid item xs={12} sm={6} md={4} lg={3} key={room.id}>
                  <RoomCard
                    room={room}
                    selected={selectedRoom?.id === room.id}
                    onClick={() => setSelectedRoom(room)}
                    equipmentCount={selectedRoom?.id === room.id ? roomEquipment.length : equipCount}
                  />
                </Grid>
              );
            })}
          </Grid>
        </Box>
      </Fade>

      {/* Equipment List */}
      {selectedRoom && (
        <Fade in={true}>
          <Paper sx={{ p: 3 }}>
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
              <Typography variant="h6" sx={{ fontWeight: 600 }}>
                🔧 Équipements - {selectedRoom.name}
              </Typography>
              <Button
                variant="contained"
                size="large"
                startIcon={<AddIcon />}
                onClick={() => setAddModalOpen(true)}
                sx={{
                  borderRadius: 2,
                  px: 3,
                  py: 1.5,
                  boxShadow: 2,
                  '&:hover': {
                    boxShadow: 4,
                    transform: 'translateY(-2px)'
                  },
                  transition: 'all 0.3s ease'
                }}
              >
                Ajouter équipement
              </Button>
            </Box>

            {error && (
              <Alert severity="error" sx={{ mb: 2 }}>
                {error}
              </Alert>
            )}

            {loading && (
              <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
                <CircularProgress />
              </Box>
            )}

            {!loading && (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell><strong>Équipement</strong></TableCell>
                      <TableCell align="center"><strong>Quantité</strong></TableCell>
                      <TableCell align="center"><strong>État</strong></TableCell>
                      <TableCell align="center"><strong>Requis pour TP</strong></TableCell>
                      <TableCell align="right"><strong>Actions</strong></TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {roomEquipment.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} align="center">
                          <Typography variant="body2" color="text.secondary">
                            Aucun équipement assigné
                          </Typography>
                        </TableCell>
                      </TableRow>
                    ) : (
                      roomEquipment.map((equipment) => (
                        <TableRow key={equipment.id}>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              <Typography variant="body2">{equipment.name}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                ({equipment.code})
                              </Typography>
                            </Box>
                          </TableCell>
                          <TableCell align="center">
                            <Chip label={equipment.quantity} size="small" />
                          </TableCell>
                          <TableCell align="center">
                            {equipment.is_functional ? (
                              <Tooltip title="Fonctionnel">
                                <CheckIcon color="success" />
                              </Tooltip>
                            ) : (
                              <Tooltip title="Non fonctionnel">
                                <CancelIcon color="error" />
                              </Tooltip>
                            )}
                          </TableCell>
                          <TableCell align="center">
                            {equipment.is_required_for_labs ? (
                              <Chip label="Requis" color="warning" size="small" />
                            ) : (
                              <Chip label="Optionnel" size="small" />
                            )}
                          </TableCell>
                          <TableCell align="right">
                            <IconButton
                              size="small"
                              onClick={() => openEditModal(equipment)}
                              color="primary"
                            >
                              <EditIcon />
                            </IconButton>
                            <IconButton
                              size="small"
                              onClick={() => handleDeleteEquipment(equipment.id)}
                              color="error"
                            >
                              <DeleteIcon />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Paper>
        </Fade>
      )}

      {/* Add Equipment Modal */}
      <Dialog 
        open={addModalOpen} 
        onClose={() => setAddModalOpen(false)} 
        maxWidth="md" 
        fullWidth
        PaperProps={{
          sx: {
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
              <Typography variant="h4">🔧</Typography>
            </Box>
            <Typography variant="h5" fontWeight="bold" color="primary.dark">
              Ajouter un équipement
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ pt: 4, pb: 3, px: 4 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <FormControl fullWidth>
              <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>Type d'équipement *</InputLabel>
              <Select
                value={formData.equipment_type_id}
                label="Type d'équipement *"
                onChange={(e) => setFormData({ ...formData, equipment_type_id: e.target.value })}
                sx={{
                  minHeight: '64px',
                  borderRadius: 2,
                  '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                  '&:hover': {
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }
                }}
              >
                {equipmentTypes.map((type) => (
                  <MenuItem key={type.id} value={type.id}>
                    {type.name}
                    {type.is_required_for_labs && (
                      <Chip label="Requis TP" size="small" color="warning" sx={{ ml: 1 }} />
                    )}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <TextField
              fullWidth
              type="number"
              label="Quantité *"
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) })}
              inputProps={{ min: 1 }}
              sx={{
                '& .MuiInputBase-root': {
                  fontSize: '1.05rem',
                  minHeight: '64px',
                  borderRadius: 2
                },
                '& .MuiOutlinedInput-root:hover': {
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }
              }}
            />

            <TextField
              fullWidth
              type="date"
              label="Date d'achat"
              value={formData.purchase_date}
              onChange={(e) => setFormData({ ...formData, purchase_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              sx={{
                '& .MuiInputBase-root': {
                  fontSize: '1.05rem',
                  minHeight: '64px',
                  borderRadius: 2
                },
                '& .MuiOutlinedInput-root:hover': {
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }
              }}
            />

            <TextField
              fullWidth
              type="date"
              label="Fin de garantie"
              value={formData.warranty_expiry}
              onChange={(e) => setFormData({ ...formData, warranty_expiry: e.target.value })}
              InputLabelProps={{ shrink: true }}
              sx={{
                '& .MuiInputBase-root': {
                  fontSize: '1.05rem',
                  minHeight: '64px',
                  borderRadius: 2
                },
                '& .MuiOutlinedInput-root:hover': {
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }
              }}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 4, py: 3, gap: 2 }}>
          <Button 
            onClick={() => setAddModalOpen(false)}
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
            onClick={handleAddEquipment}
            variant="contained"
            disabled={loading || !formData.equipment_type_id}
            size="large"
            sx={{
              px: 4,
              py: 1.5,
              fontSize: '1rem',
              minWidth: '140px',
              fontWeight: 'bold'
            }}
          >
            {loading ? <CircularProgress size={24} /> : 'Ajouter'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit Equipment Modal */}
      <Dialog 
        open={editModalOpen} 
        onClose={() => setEditModalOpen(false)} 
        maxWidth="md" 
        fullWidth
        PaperProps={{
          sx: {
            borderRadius: 3,
            boxShadow: 24
          }
        }}
      >
        <DialogTitle sx={{ 
          pb: 2, 
          pt: 3,
          borderBottom: '2px solid',
          borderColor: 'warning.main',
          background: 'linear-gradient(135deg, #fff9e6 0%, #ffe0b2 100%)'
        }}>
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5 }}>
            <Box sx={{ 
              backgroundColor: 'warning.main', 
              color: 'white', 
              borderRadius: 2, 
              p: 1.5,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Typography variant="h4">✏️</Typography>
            </Box>
            <Typography variant="h5" fontWeight="bold" color="warning.dark">
              Modifier l'équipement
            </Typography>
          </Box>
        </DialogTitle>
        <DialogContent sx={{ pt: 4, pb: 3, px: 4 }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
            <TextField
              fullWidth
              type="number"
              label="Quantité *"
              value={formData.quantity}
              onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) })}
              inputProps={{ min: 1 }}
              sx={{
                '& .MuiInputBase-root': {
                  fontSize: '1.05rem',
                  minHeight: '64px',
                  borderRadius: 2
                },
                '& .MuiOutlinedInput-root:hover': {
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }
              }}
            />

            <FormControl fullWidth>
              <InputLabel sx={{ fontSize: '1.1rem', fontWeight: 500 }}>État *</InputLabel>
              <Select
                value={formData.is_functional}
                label="État *"
                onChange={(e) => setFormData({ ...formData, is_functional: e.target.value })}
                sx={{
                  minHeight: '64px',
                  borderRadius: 2,
                  '& .MuiSelect-select': { py: 2, fontSize: '1.05rem' },
                  '&:hover': {
                    boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                  }
                }}
              >
                <MenuItem value={true}>Fonctionnel</MenuItem>
                <MenuItem value={false}>Non fonctionnel</MenuItem>
              </Select>
            </FormControl>

            <TextField
              fullWidth
              type="date"
              label="Date d'achat"
              value={formData.purchase_date}
              onChange={(e) => setFormData({ ...formData, purchase_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              sx={{
                '& .MuiInputBase-root': {
                  fontSize: '1.05rem',
                  minHeight: '64px',
                  borderRadius: 2
                },
                '& .MuiOutlinedInput-root:hover': {
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }
              }}
            />

            <TextField
              fullWidth
              type="date"
              label="Fin de garantie"
              value={formData.warranty_expiry}
              onChange={(e) => setFormData({ ...formData, warranty_expiry: e.target.value })}
              InputLabelProps={{ shrink: true }}
              sx={{
                '& .MuiInputBase-root': {
                  fontSize: '1.05rem',
                  minHeight: '64px',
                  borderRadius: 2
                },
                '& .MuiOutlinedInput-root:hover': {
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
                }
              }}
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 4, py: 3, gap: 2 }}>
          <Button 
            onClick={() => setEditModalOpen(false)}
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
            onClick={handleUpdateEquipment} 
            variant="contained" 
            disabled={loading}
            size="large"
            sx={{
              px: 4,
              py: 1.5,
              fontSize: '1rem',
              minWidth: '180px',
              fontWeight: 'bold'
            }}
          >
            {loading ? <CircularProgress size={24} /> : 'Enregistrer'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}

export default EquipmentManager;
