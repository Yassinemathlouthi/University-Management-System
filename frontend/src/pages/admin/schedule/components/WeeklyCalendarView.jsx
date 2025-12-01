import React, { useState } from 'react';
import {
  Box,
  Typography,
  IconButton,
  Tooltip,
  Paper,
  Chip,
  Button
} from '@mui/material';
import {
  ChevronLeft,
  ChevronRight,
  Person as PersonIcon,
  Room as RoomIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Download as DownloadIcon
} from '@mui/icons-material';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const DAYS_FR = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const DAYS_SHORT = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];

// 5 Time slots matching the standard French university schedule
const TIME_SLOTS = [
  { time: '08:30', label: 'S1: 08:30-10:00' },
  { time: '10:10', label: 'S2: 10:10-11:40' },
  { time: '11:50', label: 'S3: 11:50-13:20' },
  { time: '14:30', label: 'S4: 14:30-16:00' },
  { time: '16:10', label: 'S5: 16:10-17:40' }
];

const SESSION_TYPE_COLORS = {
  'Cours': { bg: '#bbdefb', border: '#2196f3', text: '#0d47a1' },
  'TD': { bg: '#c8e6c9', border: '#4caf50', text: '#1b5e20' },
  'TP': { bg: '#ffe0b2', border: '#ff9800', text: '#e65100' }
};

function WeeklyCalendarView({ sessions, onSessionClick, onSessionEdit, onSessionDelete, onCellClick }) {
  const [currentWeek, setCurrentWeek] = useState(getWeekDates());

  function getWeekDates(offset = 0) {
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - today.getDay() + 1 + (offset * 7));
    
    return Array.from({ length: 6 }, (_, i) => {
      const date = new Date(monday);
      date.setDate(monday.getDate() + i);
      return date;
    });
  }

  const goToWeek = (offset) => {
    setCurrentWeek(getWeekDates(offset));
  };

  // Convert time string to minutes from midnight
  const timeToMinutes = (timeStr) => {
    if (!timeStr) return 0;
    const [hours, minutes] = timeStr.split(':').map(Number);
    return hours * 60 + minutes;
  };

  // Calculate position and height for session based on 5 discrete time slots
  const getSessionStyle = (session) => {
    // Define the 5 time slots with compact heights (70px each = 350px total for 5 sessions)
    const timeSlotMap = {
      '08:30': { top: 5, height: 70 },    // Séance 1: 08:30-10:00
      '10:10': { top: 80, height: 70 },   // Séance 2: 10:10-11:40
      '11:50': { top: 155, height: 70 },  // Séance 3: 11:50-13:20
      '14:30': { top: 230, height: 70 },  // Séance 4: 14:30-16:00
      '16:10': { top: 305, height: 70 }   // Séance 5: 16:10-17:40
    };
    
    // Get start time in HH:MM format
    const startTime = session.start_time?.substring(0, 5);
    
    // Find matching time slot
    const slot = timeSlotMap[startTime];
    
    if (slot) {
      return {
        top: `${slot.top}px`,
        height: `${slot.height}px`
      };
    }
    
    // Fallback: try to match common variations
    const timeVariations = {
      '08:00': '08:30', '09:00': '08:30',
      '10:00': '10:10', '11:00': '10:10',
      '12:00': '11:50', '13:00': '11:50',
      '14:00': '14:30', '15:00': '14:30',
      '16:00': '16:10', '17:00': '16:10'
    };
    
    const mappedTime = timeVariations[startTime];
    if (mappedTime && timeSlotMap[mappedTime]) {
      const slot = timeSlotMap[mappedTime];
      return {
        top: `${slot.top}px`,
        height: `${slot.height}px`
      };
    }
    
    // Last fallback - compact calculation
    const startMinutes = timeToMinutes(session.start_time);
    const baseTime = 8 * 60 + 30; // 08:30
    const topPosition = Math.max(0, ((startMinutes - baseTime) / 90) * 75);
    
    return {
      top: `${topPosition}px`,
      height: '70px'
    };
  };

  // Get sessions for specific day
  const getSessionsForDay = (dayOfWeek) => {
    return sessions.filter(s => s.day_of_week === dayOfWeek && s.is_active);
  };

  // Format date
  const formatDate = (date) => {
    return date.toLocaleDateString('fr-FR', { weekday: 'long' });
  };

  // Get week range string
  const getWeekRange = () => {
    const start = currentWeek[0];
    const end = currentWeek[5];
    return `${formatDate(start)} - ${formatDate(end)}`;
  };

  const exportToPDF = () => {
    try {
      const doc = new jsPDF('l', 'mm', 'a4');
      
      // Extract group name from sessions
      const groupName = sessions.length > 0 ? (sessions[0].group_name || 'Groupe') : 'Groupe';
      
      // Title
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('Emploi du Temps', 148, 12, { align: 'center' });
      
      // Group name in blue
      doc.setFontSize(14);
      doc.setTextColor(33, 150, 243); // Blue color
      doc.text(groupName, 148, 20, { align: 'center' });
      
      // Week range
      doc.setFontSize(11);
      doc.setTextColor(0, 0, 0); // Reset to black
      doc.setFont('helvetica', 'normal');
      doc.text(getWeekRange(), 148, 27, { align: 'center' });
      
      // Color legend
      doc.setFontSize(8);
      doc.setFont('helvetica', 'bold');
      doc.text('Légende:', 15, 35);
      doc.setFont('helvetica', 'normal');
      
      // Cours - Blue
      doc.setFillColor(227, 242, 253); // Light blue
      doc.rect(35, 31, 8, 4, 'F');
      doc.text('📚 Cours', 45, 34);
      
      // TD - Green
      doc.setFillColor(232, 245, 233); // Light green
      doc.rect(75, 31, 8, 4, 'F');
      doc.text('✏️ TD', 85, 34);
      
      // TP - Orange
      doc.setFillColor(255, 243, 224); // Light orange
      doc.rect(105, 31, 8, 4, 'F');
      doc.text('🔬 TP', 115, 34);
      
      // Prepare table data with session types
      const headers = ['Horaire', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
      const tableData = [];
      const cellMetadata = []; // Store session types for coloring
      
      TIME_SLOTS.forEach((slot) => {
        const row = [slot.label];
        const metaRow = [null]; // First column has no session
        
        for (let dayOfWeek = 1; dayOfWeek <= 6; dayOfWeek++) {
          const daySessions = sessions.filter(
            s => s.day_of_week === dayOfWeek && 
                 s.is_active && 
                 s.start_time?.substring(0, 5) === slot.time
          );
          
          if (daySessions.length > 0) {
            const session = daySessions[0]; // Take first session for this slot
            const sessionType = session.session_type || 'Cours';
            const emoji = sessionType === 'TP' ? '🔬' : sessionType === 'TD' ? '✏️' : '📚';
            
            const sessionText = 
              `${emoji} ${session.course_name || session.subject_name}\n` +
              `${sessionType} - ${session.teacher_name}\n` +
              `${session.room_name || 'Sans salle'}`;
            
            row.push(sessionText);
            metaRow.push(sessionType);
          } else {
            row.push('');
            metaRow.push(null);
          }
        }
        
        tableData.push(row);
        cellMetadata.push(metaRow);
      });
      
      // Add table with color coding
      autoTable(doc, {
        head: [headers],
        body: tableData,
        startY: 40,
        theme: 'grid',
        styles: {
          fontSize: 8,
          cellPadding: 3,
          valign: 'top',
          lineColor: [220, 220, 220],
          lineWidth: 0.1
        },
        headStyles: {
          fillColor: [33, 150, 243],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center',
          fontSize: 9
        },
        columnStyles: {
          0: { cellWidth: 28, fontStyle: 'bold', halign: 'center', fillColor: [245, 245, 245] },
          1: { cellWidth: 42 },
          2: { cellWidth: 42 },
          3: { cellWidth: 42 },
          4: { cellWidth: 42 },
          5: { cellWidth: 42 },
          6: { cellWidth: 42 }
        },
        margin: { top: 40, left: 10, right: 10 },
        didParseCell: function(data) {
          // Color cells based on session type
          if (data.section === 'body' && data.column.index > 0) {
            const rowIndex = data.row.index;
            const colIndex = data.column.index;
            const sessionType = cellMetadata[rowIndex]?.[colIndex];
            
            if (sessionType === 'Cours') {
              data.cell.styles.fillColor = [227, 242, 253]; // Light blue
            } else if (sessionType === 'TD') {
              data.cell.styles.fillColor = [232, 245, 233]; // Light green
            } else if (sessionType === 'TP') {
              data.cell.styles.fillColor = [255, 243, 224]; // Light orange
            }
          }
        }
      });
      
      // Footer
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.setTextColor(100, 100, 100);
        doc.text(
          `Généré le ${new Date().toLocaleDateString('fr-FR')} à ${new Date().toLocaleTimeString('fr-FR')} - Page ${i}/${pageCount}`,
          148,
          200,
          { align: 'center' }
        );
      }
      
      // Save PDF
      doc.save(`emploi-du-temps-${groupName.replace(/\s+/g, '-')}-${new Date().toISOString().split('T')[0]}.pdf`);
      alert('✅ PDF téléchargé avec succès avec couleurs et groupe!');
    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('❌ Erreur lors de la génération du PDF: ' + (error.message || 'Erreur inconnue'));
    }
  };

  return (
    <Box sx={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Week Navigation */}
      <Box sx={{ 
        display: 'flex', 
        alignItems: 'center', 
        justifyContent: 'space-between',
        mb: 2,
        p: 2,
        bgcolor: 'background.paper',
        borderRadius: 1,
        boxShadow: 1
      }}>
        <IconButton onClick={() => goToWeek(-1)} size="small">
          <ChevronLeft />
        </IconButton>
        <Typography variant="h6" fontWeight="bold">
          {getWeekRange()}
        </Typography>
        <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
          <Button
            variant="contained"
            color="error"
            size="small"
            onClick={exportToPDF}
            startIcon={<DownloadIcon />}
            sx={{ textTransform: 'none' }}
          >
            PDF
          </Button>
          <IconButton onClick={() => goToWeek(1)} size="small">
            <ChevronRight />
          </IconButton>
        </Box>
      </Box>

      {/* Calendar Grid */}
      <Paper sx={{ flex: 1, overflow: 'auto', position: 'relative' }}>
        <Box sx={{ display: 'flex', minWidth: 1000 }}>
          {/* Time Column */}
          <Box sx={{ 
            width: 80, 
            flexShrink: 0, 
            borderRight: '1px solid',
            borderColor: 'divider',
            bgcolor: 'grey.50'
          }}>
            {/* Empty header cell */}
            <Box sx={{ height: 60, borderBottom: '2px solid', borderColor: 'divider' }} />
            
            {/* Time labels - 5 slots */}
            {TIME_SLOTS.map((slot, index) => (
              <Box
                key={slot.time}
                sx={{
                  height: 75,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'column',
                  borderBottom: '1px solid',
                  borderColor: 'divider',
                  py: 0.5
                }}
              >
                <Typography variant="caption" color="text.secondary" fontWeight="bold" sx={{ fontSize: '0.7rem' }}>
                  S{index + 1}
                </Typography>
                <Typography variant="caption" color="text.secondary" sx={{ fontSize: '0.6rem', lineHeight: 1.2 }}>
                  {slot.time}
                </Typography>
              </Box>
            ))}
          </Box>

          {/* Days Columns */}
          <Box sx={{ flex: 1, display: 'flex' }}>
            {[1, 2, 3, 4, 5, 6].map((dayOfWeek, dayIndex) => {
              const daySessions = getSessionsForDay(dayOfWeek);
              const date = currentWeek[dayIndex];
              const isToday = new Date().toDateString() === date.toDateString();

              return (
                <Box
                  key={dayOfWeek}
                  sx={{
                    flex: 1,
                    borderRight: dayIndex < 5 ? '1px solid' : 'none',
                    borderColor: 'divider',
                    position: 'relative',
                    bgcolor: isToday ? 'primary.50' : 'background.paper'
                  }}
                >
                  {/* Day Header */}
                  <Box
                    sx={{
                      height: 60,
                      borderBottom: '2px solid',
                      borderColor: 'divider',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      bgcolor: isToday ? 'primary.main' : 'grey.100',
                      color: isToday ? 'white' : 'text.primary',
                      position: 'sticky',
                      top: 0,
                      zIndex: 10
                    }}
                  >
                    <Typography variant="body2" fontWeight="bold" sx={{ fontSize: '0.75rem' }}>
                      {DAYS_SHORT[dayIndex]}
                    </Typography>
                    <Typography variant="h6" fontWeight="bold" sx={{ fontSize: '1.1rem' }}>
                      {date.getDate()}
                    </Typography>
                    <Typography variant="caption" sx={{ fontSize: '0.65rem' }}>
                      {date.toLocaleDateString('fr-FR', { month: 'short' })}
                    </Typography>
                  </Box>

                  {/* Time Grid Lines */}
                  <Box sx={{ position: 'absolute', top: 60, left: 0, right: 0, bottom: 0 }}>
                    {TIME_SLOTS.map((slot, index) => (
                      <Box
                        key={slot.time}
                        onClick={() => onCellClick && onCellClick(dayOfWeek, slot.time)}
                        sx={{
                          height: 75,
                          borderBottom: '1px solid',
                          borderColor: 'divider',
                          cursor: 'pointer',
                          '&:hover': {
                            bgcolor: 'action.hover'
                          }
                        }}
                      />
                    ))}
                  </Box>

                  {/* Sessions */}
                  <Box sx={{ position: 'absolute', top: 60, left: 4, right: 4, bottom: 0, overflow: 'hidden' }}>
                    {daySessions.map((session) => {
                      const style = getSessionStyle(session);
                      const colors = SESSION_TYPE_COLORS[session.session_type] || SESSION_TYPE_COLORS['Cours'];

                      return (
                        <Tooltip
                          key={session.id}
                          title={
                            <Box>
                              <Typography variant="body2" fontWeight="bold">
                                {session.course_name || session.subject_name}
                              </Typography>
                              <Typography variant="caption" display="block">
                                📚 {session.session_type}
                              </Typography>
                              <Typography variant="caption" display="block">
                                👨‍🏫 {session.teacher_name}
                              </Typography>
                              {session.room_name && (
                                <Typography variant="caption" display="block">
                                  🏛️ {session.room_name} {session.building && `- ${session.building}`}
                                </Typography>
                              )}
                              <Typography variant="caption" display="block">
                                👥 {session.group_name}
                              </Typography>
                              <Typography variant="caption" display="block" sx={{ mt: 0.5 }}>
                                🕐 {session.start_time?.substring(0, 5)} - {session.end_time?.substring(0, 5)}
                              </Typography>
                            </Box>
                          }
                          arrow
                          placement="right"
                        >
                          <Paper
                            onClick={(e) => {
                              e.stopPropagation();
                              onSessionClick && onSessionClick(session);
                            }}
                            sx={{
                              position: 'absolute',
                              ...style,
                              width: 'calc(100% - 8px)',
                              maxHeight: style.height,
                              p: 0.5,
                              cursor: 'pointer',
                              bgcolor: colors.bg,
                              borderLeft: '3px solid',
                              borderColor: colors.border,
                              overflow: 'hidden',
                              transition: 'all 0.2s',
                              boxSizing: 'border-box',
                              '&:hover': {
                                transform: 'scale(1.02)',
                                boxShadow: 3,
                                zIndex: 10
                              }
                            }}
                          >
                            {/* Session Content */}
                            <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden', justifyContent: 'space-between' }}>
                              <Box>
                                <Typography 
                                  variant="caption" 
                                  fontWeight="bold" 
                                  sx={{ 
                                    color: colors.text,
                                    lineHeight: 1.1,
                                    mb: 0.25,
                                    fontSize: '0.7rem'
                                  }}
                                  noWrap
                                >
                                  {session.course_code || session.subject_name}
                                </Typography>
                                
                                <Typography 
                                  variant="caption" 
                                  sx={{ 
                                    fontSize: '0.6rem',
                                    color: colors.text,
                                    opacity: 0.8,
                                    lineHeight: 1.1,
                                    display: 'block'
                                  }}
                                  noWrap
                                >
                                  <PersonIcon sx={{ fontSize: 9, verticalAlign: 'middle', mr: 0.25 }} />
                                  {session.teacher_name?.split(' ').slice(0, 2).join(' ')}
                                </Typography>
                                
                                {session.room_name && (
                                  <Typography 
                                    variant="caption" 
                                    sx={{ 
                                      fontSize: '0.6rem',
                                      color: colors.text,
                                      opacity: 0.8,
                                      lineHeight: 1.1,
                                      display: 'block'
                                    }}
                                    noWrap
                                  >
                                    <RoomIcon sx={{ fontSize: 9, verticalAlign: 'middle', mr: 0.25 }} />
                                    {session.room_name}
                                  </Typography>
                                )}
                              </Box>
                              
                              <Box sx={{ display: 'flex', gap: 0.5, alignItems: 'center', mt: 0.25 }}>
                                <Chip
                                  label={session.session_type}
                                  size="small"
                                  sx={{
                                    height: 14,
                                    fontSize: '0.55rem',
                                    bgcolor: colors.border,
                                    color: 'white',
                                    '& .MuiChip-label': { px: 0.5, py: 0 }
                                  }}
                                />
                                <Typography variant="caption" sx={{ fontSize: '0.55rem', color: colors.text, opacity: 0.7 }}>
                                  {session.start_time?.substring(0, 5)}
                                </Typography>
                              </Box>

                              {/* Action buttons - show only on hover */}
                              <Box
                                sx={{
                                  position: 'absolute',
                                  top: 2,
                                  right: 2,
                                  display: 'flex',
                                  gap: 0.25,
                                  opacity: 0,
                                  transition: 'opacity 0.2s',
                                  '.MuiPaper-root:hover &': {
                                    opacity: 1
                                  }
                                }}
                              >
                                {onSessionEdit && (
                                  <Tooltip title="Modifier" arrow>
                                    <IconButton
                                      size="small"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        onSessionEdit(session);
                                      }}
                                      sx={{
                                        bgcolor: 'rgba(255, 255, 255, 0.95)',
                                        width: 20,
                                        height: 20,
                                        '&:hover': { 
                                          bgcolor: 'primary.light',
                                          color: 'white'
                                        }
                                      }}
                                    >
                                      <EditIcon sx={{ fontSize: 12 }} />
                                    </IconButton>
                                  </Tooltip>
                                )}
                                {onSessionDelete && (
                                  <Tooltip title="Supprimer" arrow>
                                    <IconButton
                                      size="small"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        if (window.confirm('Êtes-vous sûr de vouloir supprimer cette séance ?')) {
                                          onSessionDelete(session);
                                        }
                                      }}
                                      sx={{
                                        bgcolor: 'rgba(255, 255, 255, 0.95)',
                                        width: 20,
                                        height: 20,
                                        '&:hover': { 
                                          bgcolor: 'error.main',
                                          color: 'white'
                                        }
                                      }}
                                    >
                                      <DeleteIcon sx={{ fontSize: 12 }} />
                                    </IconButton>
                                  </Tooltip>
                                )}
                              </Box>
                            </Box>
                          </Paper>
                        </Tooltip>
                      );
                    })}
                  </Box>
                </Box>
              );
            })}
          </Box>
        </Box>
      </Paper>

      {/* Legend */}
      <Box sx={{ 
        mt: 2, 
        p: 2, 
        bgcolor: 'background.paper', 
        borderRadius: 1,
        display: 'flex',
        gap: 3,
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        boxShadow: 1
      }}>
        <Typography variant="body2" fontWeight="bold">
          Légende:
        </Typography>
        {Object.entries(SESSION_TYPE_COLORS).map(([type, colors]) => (
          <Box key={type} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
            <Box 
              sx={{ 
                width: 20, 
                height: 20, 
                bgcolor: colors.bg, 
                borderLeft: '4px solid',
                borderColor: colors.border,
                borderRadius: 0.5 
              }} 
            />
            <Typography variant="body2">{type}</Typography>
          </Box>
        ))}
      </Box>
    </Box>
  );
}

export default WeeklyCalendarView;
