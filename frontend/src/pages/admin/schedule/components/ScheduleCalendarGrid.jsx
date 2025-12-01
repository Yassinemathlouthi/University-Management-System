import React from 'react';
import {
  Box,
  Paper,
  Typography,
  Chip,
  Tooltip,
  Card,
  CardContent
} from '@mui/material';
import {
  Person as PersonIcon,
  Room as RoomIcon,
  School as SchoolIcon
} from '@mui/icons-material';

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

const SESSION_TYPE_COLORS = {
  Cours: '#1976d2',
  TD: '#2e7d32',
  TP: '#ed6c02'
};

function ScheduleCalendarGrid({ sessions, timeSlots, onCellClick, onSessionClick }) {
  // Group sessions by day and time
  const getSessionsForDayAndTime = (dayOfWeek, timeSlot) => {
    return sessions.filter(
      (session) =>
        session.day_of_week === dayOfWeek &&
        session.start_time === timeSlot.start_time &&
        session.end_time === timeSlot.end_time &&
        session.is_active
    );
  };

  const formatTime = (time) => {
    if (!time) return '';
    return time.substring(0, 5); // HH:MM
  };

  return (
    <Box sx={{ overflowX: 'auto' }}>
      <Box sx={{ minWidth: 900 }}>
        {/* Header Row - Days */}
        <Box sx={{ display: 'grid', gridTemplateColumns: '150px repeat(6, 1fr)', gap: 1, mb: 1 }}>
          <Box sx={{ p: 2, bgcolor: 'primary.main', color: 'white', borderRadius: 1, fontWeight: 'bold' }}>
            Horaires
          </Box>
          {DAYS.map((day, index) => (
            <Box
              key={day}
              sx={{
                p: 2,
                bgcolor: 'primary.main',
                color: 'white',
                textAlign: 'center',
                borderRadius: 1,
                fontWeight: 'bold'
              }}
            >
              {day}
            </Box>
          ))}
        </Box>

        {/* Time Slots Rows */}
        {timeSlots.map((timeSlot) => (
          <Box
            key={timeSlot.id}
            sx={{ display: 'grid', gridTemplateColumns: '150px repeat(6, 1fr)', gap: 1, mb: 1 }}
          >
            {/* Time Label */}
            <Box
              sx={{
                p: 2,
                bgcolor: 'grey.100',
                borderRadius: 1,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Typography variant="body2" fontWeight="bold">
                {timeSlot.name}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {formatTime(timeSlot.start_time)} - {formatTime(timeSlot.end_time)}
              </Typography>
            </Box>

            {/* Day Cells */}
            {[1, 2, 3, 4, 5, 6].map((dayOfWeek) => {
              const daySessions = getSessionsForDayAndTime(dayOfWeek, timeSlot);
              const isEmpty = daySessions.length === 0;

              return (
                <Box
                  key={`${dayOfWeek}-${timeSlot.id}`}
                  onClick={() => isEmpty && onCellClick(dayOfWeek, timeSlot)}
                  sx={{
                    minHeight: 120,
                    maxHeight: 120,
                    p: 1,
                    bgcolor: isEmpty ? 'grey.50' : 'white',
                    border: '2px solid',
                    borderColor: isEmpty ? 'grey.300' : 'primary.light',
                    borderRadius: 1,
                    cursor: isEmpty ? 'pointer' : 'default',
                    transition: 'all 0.2s',
                    '&:hover': isEmpty
                      ? {
                          bgcolor: 'primary.50',
                          borderColor: 'primary.main',
                          transform: 'scale(1.02)'
                        }
                      : {},
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 0.5,
                    overflow: 'auto'
                  }}
                >
                  {isEmpty ? (
                    <Box
                      sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        height: '100%',
                        color: 'text.secondary',
                        fontSize: '0.875rem'
                      }}
                    >
                      + Ajouter
                    </Box>
                  ) : (
                    daySessions.map((session) => (
                      <Tooltip
                        key={session.id}
                        title={
                          <Box>
                            <Typography variant="body2" fontWeight="bold">
                              {session.course_name}
                            </Typography>
                            {session.subject_name && (
                              <Typography variant="caption">{session.subject_name}</Typography>
                            )}
                            <Typography variant="caption" display="block">
                              👨‍🏫 {session.teacher_name}
                            </Typography>
                            {session.room_name && (
                              <Typography variant="caption" display="block">
                                🏛️ {session.room_name}
                              </Typography>
                            )}
                            <Typography variant="caption" display="block">
                              👥 {session.group_name}
                            </Typography>
                          </Box>
                        }
                        arrow
                      >
                        <Card
                          onClick={() => onSessionClick(session)}
                          sx={{
                            cursor: 'pointer',
                            bgcolor: SESSION_TYPE_COLORS[session.session_type] || 'grey.500',
                            color: 'white',
                            maxHeight: '100%',
                            overflow: 'hidden',
                            '&:hover': {
                              opacity: 0.9,
                              transform: 'scale(1.02)'
                            },
                            transition: 'all 0.2s',
                            boxShadow: 2
                          }}
                        >
                          <CardContent sx={{ p: 1, '&:last-child': { pb: 1 }, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <Typography variant="caption" fontWeight="bold" display="block" noWrap>
                              {session.course_code || session.course_name}
                            </Typography>
                            <Typography variant="caption" display="block" noWrap sx={{ opacity: 0.9 }}>
                              <PersonIcon sx={{ fontSize: 12, verticalAlign: 'middle', mr: 0.5 }} />
                              {session.teacher_name?.split(' ')[0]}
                            </Typography>
                            {session.room_name && (
                              <Typography variant="caption" display="block" noWrap sx={{ opacity: 0.9 }}>
                                <RoomIcon sx={{ fontSize: 12, verticalAlign: 'middle', mr: 0.5 }} />
                                {session.room_name}
                              </Typography>
                            )}
                            <Chip
                              label={session.session_type}
                              size="small"
                              sx={{
                                height: 16,
                                fontSize: '0.65rem',
                                bgcolor: 'rgba(255,255,255,0.3)',
                                color: 'white',
                                mt: 0.5
                              }}
                            />
                          </CardContent>
                        </Card>
                      </Tooltip>
                    ))
                  )}
                </Box>
              );
            })}
          </Box>
        ))}

        {/* Legend */}
        <Box sx={{ mt: 3, display: 'flex', gap: 2, flexWrap: 'wrap', justifyContent: 'center' }}>
          <Typography variant="body2" fontWeight="bold" sx={{ mr: 2 }}>
            Légende:
          </Typography>
          {Object.entries(SESSION_TYPE_COLORS).map(([type, color]) => (
            <Box key={type} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
              <Box sx={{ width: 16, height: 16, bgcolor: color, borderRadius: 0.5 }} />
              <Typography variant="body2">{type}</Typography>
            </Box>
          ))}
        </Box>
      </Box>
    </Box>
  );
}

export default ScheduleCalendarGrid;
