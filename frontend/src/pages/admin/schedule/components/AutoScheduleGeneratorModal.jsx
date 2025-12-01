import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Box,
  Typography,
  Stepper,
  Step,
  StepLabel,
  CircularProgress,
  Alert,
  Chip,
  List,
  ListItem,
  ListItemText,
  LinearProgress
} from '@mui/material';
import {
  AutoAwesome as AutoIcon,
  CheckCircle as SuccessIcon,
  Warning as WarningIcon,
  Error as ErrorIcon
} from '@mui/icons-material';
import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000';

const steps = ['Sélection du Groupe', 'Configuration', 'Génération'];

function AutoScheduleGeneratorModal({ open, onClose, onGenerated }) {
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  
  // Form data
  const [departments, setDepartments] = useState([]);
  const [specialties, setSpecialties] = useState([]);
  const [groups, setGroups] = useState([]);
  
  const [selectedDepartment, setSelectedDepartment] = useState('');
  const [selectedSpecialty, setSelectedSpecialty] = useState('');
  const [selectedGroup, setSelectedGroup] = useState('');
  
  const [scheduleName, setScheduleName] = useState('');
  const [description, setDescription] = useState('');
  
  // Results
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (open) {
      loadDepartments();
    }
  }, [open]);

  useEffect(() => {
    if (selectedDepartment) {
      loadSpecialties(selectedDepartment);
      setSelectedSpecialty('');
      setSelectedGroup('');
    }
  }, [selectedDepartment]);

  useEffect(() => {
    if (selectedSpecialty) {
      loadGroups(selectedSpecialty);
      setSelectedGroup('');
    }
  }, [selectedSpecialty]);

  const loadDepartments = async () => {
    try {
      const token = localStorage.getItem('accessToken');
      const response = await axios.get(`${API_URL}/api/departments`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setDepartments(response.data);
    } catch (error) {
      console.error('Error loading departments:', error);
    }
  };

  const loadSpecialties = async (departmentId) => {
    try {
      const token = localStorage.getItem('accessToken');
      // Use API gateway which proxies to service-roles
      const response = await axios.get(`${API_URL}/api/programs?department_id=${departmentId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setSpecialties(response.data || []);
    } catch (error) {
      console.error('Error loading specialties:', error);
      setSpecialties([]);
    }
  };

  const loadGroups = async (specialtyId) => {
    try {
      const token = localStorage.getItem('accessToken');
      // Use API gateway which proxies to service-roles
      const response = await axios.get(`${API_URL}/api/groups?specialty_id=${specialtyId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      setGroups(response.data || []);
    } catch (error) {
      console.error('Error loading groups:', error);
      setGroups([]);
    }
  };

  const handleNext = () => {
    if (activeStep === 0 && !selectedGroup) {
      alert('Veuillez sélectionner un groupe');
      return;
    }
    
    if (activeStep === 1) {
      // Generate schedule
      handleGenerate();
    } else {
      setActiveStep((prev) => prev + 1);
    }
  };

  const handleBack = () => {
    setActiveStep((prev) => prev - 1);
    setError(null);
    setResult(null);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    setResult(null);

    try {
      const token = localStorage.getItem('accessToken');
      
      // Generate schedule with department and specialty filters
      // Backend will handle the filtering based on these parameters
      const response = await axios.post(
        `${API_URL}/api/schedules/admin/generate`,
        {
          group_id: selectedGroup,
          department_id: selectedDepartment,
          specialty_id: selectedSpecialty,
          name: scheduleName || undefined,
          description: description || undefined
        },
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      setResult(response.data);
      setActiveStep(2);
      
      if (response.data.warnings && response.data.warnings.length > 0) {
        console.warn('Generation warnings:', response.data.warnings);
      }
    } catch (error) {
      console.error('Generation error:', error);
      setError(error.response?.data?.message || 'Erreur lors de la génération');
    } finally {
      setGenerating(false);
    }
  };

  const handleClose = () => {
    setActiveStep(0);
    setSelectedDepartment('');
    setSelectedSpecialty('');
    setSelectedGroup('');
    setScheduleName('');
    setDescription('');
    setResult(null);
    setError(null);
    onClose();
  };

  const handleFinish = () => {
    if (onGenerated && result) {
      onGenerated(result.templateId);
    }
    handleClose();
  };

  const renderStepContent = () => {
    switch (activeStep) {
      case 0:
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, minHeight: 300 }}>
            <FormControl fullWidth>
              <InputLabel>Département</InputLabel>
              <Select
                value={selectedDepartment}
                label="Département"
                onChange={(e) => setSelectedDepartment(e.target.value)}
              >
                {departments.map((dept) => (
                  <MenuItem key={dept.id} value={dept.id}>
                    {dept.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth disabled={!selectedDepartment}>
              <InputLabel>Spécialité</InputLabel>
              <Select
                value={selectedSpecialty}
                label="Spécialité"
                onChange={(e) => setSelectedSpecialty(e.target.value)}
              >
                {specialties.map((spec) => (
                  <MenuItem key={spec.id} value={spec.id}>
                    {spec.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>

            <FormControl fullWidth disabled={!selectedSpecialty}>
              <InputLabel>Groupe</InputLabel>
              <Select
                value={selectedGroup}
                label="Groupe"
                onChange={(e) => setSelectedGroup(e.target.value)}
              >
                {groups.map((group) => (
                  <MenuItem key={group.id} value={group.id}>
                    {group.name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Box>
        );

      case 1:
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, minHeight: 300 }}>
            <Alert severity="info" icon={<AutoIcon />}>
              L'algorithme va générer automatiquement un emploi du temps complet en évitant les conflits
            </Alert>

            <TextField
              fullWidth
              label="Nom de l'emploi du temps (optionnel)"
              value={scheduleName}
              onChange={(e) => setScheduleName(e.target.value)}
              placeholder="Ex: EDT DSI 2 - Semestre 1"
            />

            <TextField
              fullWidth
              multiline
              rows={3}
              label="Description (optionnel)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Notes ou commentaires..."
            />

            {generating && (
              <Box sx={{ textAlign: 'center', py: 3 }}>
                <CircularProgress />
                <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>
                  Génération en cours...
                </Typography>
                <LinearProgress sx={{ mt: 2 }} />
              </Box>
            )}

            {error && (
              <Alert severity="error" icon={<ErrorIcon />}>
                {error}
              </Alert>
            )}
          </Box>
        );

      case 2:
        return (
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3, minHeight: 300 }}>
            {result && (
              <>
                <Alert 
                  severity={result.warnings.length > 0 ? 'warning' : 'success'} 
                  icon={result.warnings.length > 0 ? <WarningIcon /> : <SuccessIcon />}
                >
                  {result.warnings.length > 0 
                    ? 'Emploi du temps généré avec des avertissements' 
                    : 'Emploi du temps généré avec succès !'}
                </Alert>

                <Box sx={{ display: 'flex', gap: 2, justifyContent: 'center', flexWrap: 'wrap' }}>
                  <Chip 
                    label={`${result.sessions.length} séances créées`} 
                    color="primary" 
                    sx={{ fontSize: '1rem', py: 2.5 }}
                  />
                  <Chip 
                    label={`${result.stats.executionTime}ms`} 
                    sx={{ fontSize: '1rem', py: 2.5 }}
                  />
                </Box>

                {result.warnings.length > 0 && (
                  <Box>
                    <Typography variant="subtitle2" gutterBottom>
                      Avertissements :
                    </Typography>
                    <List dense>
                      {result.warnings.map((warning, index) => (
                        <ListItem key={index}>
                          <ListItemText 
                            primary={warning}
                            primaryTypographyProps={{ variant: 'body2', color: 'warning.main' }}
                          />
                        </ListItem>
                      ))}
                    </List>
                  </Box>
                )}

                <Typography variant="body2" color="text.secondary">
                  Vous pouvez maintenant consulter et modifier cet emploi du temps dans la section "Gestion des Emplois du Temps".
                </Typography>
              </>
            )}
          </Box>
        );

      default:
        return null;
    }
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
        <AutoIcon color="primary" />
        Générer un Emploi du Temps Automatique
      </DialogTitle>

      <DialogContent>
        <Box sx={{ mt: 2 }}>
          <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {renderStepContent()}
        </Box>
      </DialogContent>

      <DialogActions>
        <Button onClick={handleClose}>
          Annuler
        </Button>
        
        {activeStep > 0 && activeStep < 2 && (
          <Button onClick={handleBack}>
            Retour
          </Button>
        )}
        
        {activeStep < 2 ? (
          <Button 
            variant="contained" 
            onClick={handleNext}
            disabled={
              (activeStep === 0 && !selectedGroup) || 
              generating
            }
          >
            {activeStep === 1 ? 'Générer' : 'Suivant'}
          </Button>
        ) : (
          <Button variant="contained" color="success" onClick={handleFinish}>
            Terminer
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}

export default AutoScheduleGeneratorModal;
