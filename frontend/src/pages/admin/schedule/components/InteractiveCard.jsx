import React from 'react';
import {
  Card,
  CardContent,
  Typography,
  Box,
  Chip,
  alpha
} from '@mui/material';
import { CheckCircle as CheckIcon } from '@mui/icons-material';

const InteractiveCard = ({ 
  title, 
  subtitle, 
  icon, 
  color = '#1976d2', 
  selected = false, 
  onClick,
  badge,
  disabled = false
}) => {
  return (
    <Card
      onClick={disabled ? undefined : onClick}
      sx={{
        cursor: disabled ? 'not-allowed' : 'pointer',
        height: '100%',
        minHeight: '140px',
        position: 'relative',
        transition: 'all 0.3s cubic-bezier(0.4, 0, 0.2, 1)',
        border: `3px solid ${selected ? color : 'transparent'}`,
        backgroundColor: selected ? alpha(color, 0.08) : 'white',
        opacity: disabled ? 0.5 : 1,
        '&:hover': disabled ? {} : {
          transform: 'translateY(-8px)',
          boxShadow: `0 12px 24px ${alpha(color, 0.25)}`,
          borderColor: color,
        },
        '&:active': disabled ? {} : {
          transform: 'translateY(-4px)',
        }
      }}
    >
      {selected && (
        <Box
          sx={{
            position: 'absolute',
            top: 12,
            right: 12,
            color: color,
            display: 'flex',
            alignItems: 'center',
            gap: 0.5
          }}
        >
          <CheckIcon fontSize="small" />
        </Box>
      )}

      {badge && (
        <Chip
          label={badge}
          size="small"
          sx={{
            position: 'absolute',
            top: 12,
            left: 12,
            backgroundColor: alpha(color, 0.9),
            color: 'white',
            fontWeight: 'bold',
            fontSize: '0.75rem'
          }}
        />
      )}

      <CardContent
        sx={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          height: '100%',
          textAlign: 'center',
          pt: badge ? 5 : 3,
          pb: 3
        }}
      >
        <Box
          sx={{
            fontSize: '3rem',
            mb: 1.5,
            filter: selected ? 'none' : 'grayscale(30%)',
            transition: 'filter 0.3s'
          }}
        >
          {icon}
        </Box>

        <Typography
          variant="h6"
          component="div"
          sx={{
            fontWeight: selected ? 700 : 600,
            color: selected ? color : 'text.primary',
            mb: 0.5,
            fontSize: { xs: '1rem', sm: '1.1rem', md: '1.25rem' }
          }}
        >
          {title}
        </Typography>

        {subtitle && (
          <Typography
            variant="body2"
            color="text.secondary"
            sx={{
              fontSize: { xs: '0.75rem', sm: '0.875rem' }
            }}
          >
            {subtitle}
          </Typography>
        )}
      </CardContent>
    </Card>
  );
};

export default InteractiveCard;
