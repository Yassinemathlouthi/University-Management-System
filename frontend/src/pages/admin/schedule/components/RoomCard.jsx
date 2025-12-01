import React from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  alpha
} from '@mui/material';
import {
  CheckCircle as CheckIcon,
  Computer as ComputerIcon,
  Chair as ChairIcon,
  Videocam as ProjectorIcon,
  LocationOn as LocationIcon
} from '@mui/icons-material';

function RoomCard({ room, selected, onClick, equipmentCount = 0 }) {
  const getRoomIcon = (type) => {
    if (type?.includes('TP') || type?.includes('Informatique')) return '💻';
    if (type?.includes('TD')) return '📝';
    if (type?.includes('Cours')) return '🏛️';
    if (type?.includes('Amphi')) return '🎭';
    return '🏢';
  };

  const getRoomColor = (type) => {
    if (type?.includes('TP') || type?.includes('Informatique')) return '#4caf50';
    if (type?.includes('TD')) return '#2196f3';
    if (type?.includes('Cours')) return '#ff9800';
    if (type?.includes('Amphi')) return '#9c27b0';
    return '#757575';
  };

  const color = getRoomColor(room.type);
  const icon = getRoomIcon(room.type);

  return (
    <Card
      onClick={onClick}
      sx={{
        cursor: 'pointer',
        minHeight: '180px',
        position: 'relative',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        border: `3px solid ${selected ? color : 'transparent'}`,
        backgroundColor: selected ? alpha(color, 0.08) : 'background.paper',
        '&:hover': {
          transform: 'translateY(-8px)',
          boxShadow: `0 12px 24px ${alpha(color, 0.25)}`
        },
        '&:active': {
          transform: 'translateY(-4px)'
        }
      }}
    >
      {/* Selection Check Mark */}
      {selected && (
        <Box
          sx={{
            position: 'absolute',
            top: 12,
            right: 12,
            backgroundColor: color,
            borderRadius: '50%',
            width: 32,
            height: 32,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: 2
          }}
        >
          <CheckIcon sx={{ color: 'white', fontSize: 20 }} />
        </Box>
      )}

      {/* Equipment Count Badge */}
      {equipmentCount > 0 && (
        <Chip
          label={`${equipmentCount} équip.`}
          size="small"
          sx={{
            position: 'absolute',
            top: 12,
            left: 12,
            backgroundColor: alpha(color, 0.9),
            color: 'white',
            fontWeight: 600,
            fontSize: '0.75rem'
          }}
        />
      )}

      <CardContent sx={{ pt: 5 }}>
        {/* Room Icon */}
        <Box
          sx={{
            fontSize: '3rem',
            textAlign: 'center',
            mb: 1.5,
            transition: 'transform 0.3s ease',
            '&:hover': {
              transform: 'scale(1.1)'
            }
          }}
        >
          {icon}
        </Box>

        {/* Room Name */}
        <Typography
          variant="h6"
          component="div"
          sx={{
            fontWeight: 600,
            color: selected ? color : 'text.primary',
            textAlign: 'center',
            mb: 1,
            fontSize: { xs: '1rem', sm: '1.1rem', md: '1.25rem' }
          }}
        >
          {room.name}
        </Typography>

        {/* Building */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', mb: 0.5 }}>
          <LocationIcon sx={{ fontSize: 16, color: 'text.secondary', mr: 0.5 }} />
          <Typography variant="body2" color="text.secondary">
            {room.building || 'Bâtiment N/A'}
          </Typography>
        </Box>

        {/* Capacity */}
        <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <ChairIcon sx={{ fontSize: 16, color: 'text.secondary', mr: 0.5 }} />
          <Typography variant="body2" color="text.secondary">
            Capacité: {room.capacity || 'N/A'}
          </Typography>
        </Box>

        {/* Room Type */}
        {room.type && (
          <Box sx={{ mt: 1.5, display: 'flex', justifyContent: 'center' }}>
            <Chip
              label={room.type}
              size="small"
              sx={{
                backgroundColor: alpha(color, 0.15),
                color: color,
                fontWeight: 500,
                fontSize: '0.7rem'
              }}
            />
          </Box>
        )}
      </CardContent>
    </Card>
  );
}

export default RoomCard;
