import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  User,
  BookOpen,
  Loader,
  Download,
  ChevronLeft,
  ChevronRight,
  AlertCircle
} from 'lucide-react';
import toast from 'react-hot-toast';
import axios from 'axios';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';

const DAYS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const WEEK_TYPES = [
  { value: 'all', label: 'Toutes les semaines' },
  { value: 'odd', label: 'Semaines impaires' },
  { value: 'even', label: 'Semaines paires' }
];

// Standard 5 time slots for French university schedule
const STANDARD_TIME_SLOTS = [
  { id: '1', name: 'Séance 1', start_time: '08:30:00', end_time: '10:00:00' },
  { id: '2', name: 'Séance 2', start_time: '10:10:00', end_time: '11:40:00' },
  { id: '3', name: 'Séance 3', start_time: '11:50:00', end_time: '13:20:00' },
  { id: '4', name: 'Séance 4', start_time: '14:30:00', end_time: '16:00:00' },
  { id: '5', name: 'Séance 5', start_time: '16:10:00', end_time: '17:40:00' }
];

const SESSION_TYPE_COLORS = {
  Cours: 'bg-blue-100 border-blue-300 text-blue-800',
  TD: 'bg-green-100 border-green-300 text-green-800',
  TP: 'bg-purple-100 border-purple-300 text-purple-800',
  Examen: 'bg-red-100 border-red-300 text-red-800',
  Soutenance: 'bg-pink-100 border-pink-300 text-pink-800'
};

function StudentScheduleView() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [studentInfo, setStudentInfo] = useState(null);
  const [weekFilter, setWeekFilter] = useState('all');
  const [currentWeek, setCurrentWeek] = useState(0);

  useEffect(() => {
    loadStudentSchedule();
    // Use standard time slots instead of loading from API
    setTimeSlots(STANDARD_TIME_SLOTS);
  }, [weekFilter]);

  const loadStudentSchedule = async () => {
    setLoading(true);
    setError(null);
    try {
      const token = localStorage.getItem('accessToken');
      const user = JSON.parse(localStorage.getItem('user'));

      if (!user || !user.id) {
        throw new Error('User information not found');
      }

      // Get student schedule using new endpoint (group-based)
      const scheduleResponse = await axios.get(
        `${API_URL}/api/schedules/student/${user.id}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      const { sessions: fetchedSessions, groups, message } = scheduleResponse.data;

      if (groups && groups.length > 0) {
        setStudentInfo({
          ...user,
          group_name: groups.map(g => g.name).join(', '),
          groups: groups
        });
      }

      if (!fetchedSessions || fetchedSessions.length === 0) {
        setError(message || 'Aucune séance programmée pour le moment');
        setSessions([]);
        setLoading(false);
        return;
      }

      // Apply week type filter
      let filteredSessions = fetchedSessions;
      if (weekFilter !== 'all') {
        filteredSessions = fetchedSessions.filter(
          session => session.week_type === weekFilter || session.week_type === 'both'
        );
      }

      setSessions(filteredSessions);
    } catch (err) {
      console.error('Error loading schedule:', err);
      setError(err.response?.data?.message || 'Erreur lors du chargement de l\'emploi du temps');
      toast.error('Impossible de charger votre emploi du temps');
    } finally {
      setLoading(false);
    }
  };

  // Removed loadTimeSlots - now using STANDARD_TIME_SLOTS constant

  const getSessionsForDayAndTime = (dayIndex, timeSlot) => {
    return sessions.filter(session => {
      if (session.day_of_week !== dayIndex + 1) return false;
      // Match by time range
      return session.start_time >= timeSlot.start_time && session.start_time < timeSlot.end_time;
    });
  };

  const exportToPDF = () => {
    try {
      const doc = new jsPDF('l', 'mm', 'a4'); // Landscape orientation
      
      // Add header with group name in blue
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(37, 99, 235); // Blue color
      const groupName = studentInfo?.group_name || 'Mon Groupe';
      doc.text(`Emploi du Temps - ${groupName}`, 14, 15);
      
      // Add student info
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(0, 0, 0);
      if (studentInfo) {
        doc.text(`${studentInfo.first_name || ''} ${studentInfo.last_name || ''}`, 14, 22);
      }
      doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 28);
      doc.text(`Type de semaine: ${WEEK_TYPES.find(t => t.value === weekFilter)?.label || 'Toutes'}`, 14, 34);
      
      // Prepare table data
      const tableData = [];
      
      timeSlots.forEach(slot => {
        const row = [`${slot.name}\n${slot.start_time.substring(0,5)}-${slot.end_time.substring(0,5)}`];
        
        DAYS.forEach((day, dayIndex) => {
          const daySessions = getSessionsForDayAndTime(dayIndex, slot);
          if (daySessions.length === 0) {
            row.push('-');
          } else {
            const sessionText = daySessions.map(s => 
              `${s.subject_name || s.course_name || 'Matière'}\n${s.teacher_name || ''}\n${s.room_name && s.room_name !== 'null' ? s.room_name : ''}\n${s.session_type || ''}`
            ).join('\n\n');
            row.push(sessionText);
          }
        });
        
        tableData.push(row);
      });
      
      // Add table with color coding
      autoTable(doc, {
        head: [['Horaires', ...DAYS]],
        body: tableData,
        startY: 40,
        theme: 'grid',
        styles: {
          fontSize: 8,
          cellPadding: 3,
          overflow: 'linebreak',
          halign: 'center',
          valign: 'middle'
        },
        headStyles: {
          fillColor: [37, 99, 235], // Blue color
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center'
        },
        columnStyles: {
          0: { cellWidth: 30, fontStyle: 'bold', fillColor: [240, 240, 240] }
        },
        didParseCell: (data) => {
          // Color-code cells based on session type
          if (data.section === 'body' && data.column.index > 0) {
            const dayIndex = data.column.index - 1;
            const timeSlot = timeSlots[data.row.index];
            const daySessions = getSessionsForDayAndTime(dayIndex, timeSlot);
            
            if (daySessions.length > 0) {
              const sessionType = daySessions[0].session_type;
              if (sessionType === 'Cours') {
                data.cell.styles.fillColor = [227, 242, 253]; // Light blue
              } else if (sessionType === 'TD') {
                data.cell.styles.fillColor = [232, 245, 233]; // Light green
              } else if (sessionType === 'TP') {
                data.cell.styles.fillColor = [255, 243, 224]; // Light orange
              }
            }
          }
        },
        margin: { left: 10, right: 10 }
      });
      
      // Add legend with emojis
      const finalY = doc.lastAutoTable.finalY + 10;
      doc.setFontSize(10);
      doc.setFont('helvetica', 'bold');
      doc.text('Légende:', 14, finalY);
      
      doc.setFont('helvetica', 'normal');
      doc.setFillColor(227, 242, 253);
      doc.rect(14, finalY + 2, 5, 5, 'F');
      doc.text('📚 Cours', 21, finalY + 6);
      
      doc.setFillColor(232, 245, 233);
      doc.rect(50, finalY + 2, 5, 5, 'F');
      doc.text('✏️ TD', 57, finalY + 6);
      
      doc.setFillColor(255, 243, 224);
      doc.rect(80, finalY + 2, 5, 5, 'F');
      doc.text('🔬 TP', 87, finalY + 6);
      
      // Add footer
      const pageCount = doc.internal.getNumberOfPages();
      for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setFontSize(8);
        doc.text(
          `Page ${i} sur ${pageCount}`,
          doc.internal.pageSize.getWidth() / 2,
          doc.internal.pageSize.getHeight() - 10,
          { align: 'center' }
        );
      }
      
      // Save PDF
      const filename = `emploi_temps_${groupName.replace(/\s+/g, '_')}_${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(filename);
      
      toast.success('Emploi du temps exporté en PDF');
    } catch (error) {
      console.error('Error exporting PDF:', error);
      toast.error('Erreur lors de l\'export PDF');
    }
  };

  const getNextSession = () => {
    const now = new Date();
    const currentDay = now.getDay();
    const currentTime = now.toTimeString().slice(0, 5);
    const adjustedCurrentDay = currentDay === 0 ? 7 : currentDay;

    const upcoming = sessions.filter(session => {
      if (session.day_of_week > adjustedCurrentDay) {
        return true;
      }
      if (session.day_of_week === adjustedCurrentDay) {
        return session.start_time > currentTime;
      }
      return false;
    });

    return upcoming.sort((a, b) => {
      if (a.day_of_week !== b.day_of_week) {
        return a.day_of_week - b.day_of_week;
      }
      return a.start_time.localeCompare(b.start_time);
    })[0];
  };

  const exportToICalendar = () => {
    toast.success('Export iCal en développement');
    // TODO: Implement iCal export
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-blue-600 mx-auto mb-4" />
          <p className="text-gray-600">Chargement de votre emploi du temps...</p>
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <div className="max-w-md w-full bg-red-50 border border-red-200 rounded-lg p-6 text-center">
          <AlertCircle className="w-12 h-12 text-red-500 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-red-800 mb-2">Erreur</h3>
          <p className="text-red-600">{error}</p>
          <button
            onClick={loadStudentSchedule}
            className="mt-4 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
          >
            Réessayer
          </button>
        </div>
      </div>
    );
  }

  const nextSession = getNextSession();

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-blue-600 to-blue-800 rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Mon Emploi du Temps</h1>
              {studentInfo && (
                <div className="space-y-1">
                  <p className="text-blue-100">
                    {studentInfo.group_name}
                  </p>
                </div>
              )}
            </div>
            <Calendar className="w-16 h-16 opacity-80" />
          </div>
        </div>

        {/* Next Session Card */}
        {nextSession && (
          <div className="bg-green-50 border-l-4 border-green-500 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Clock className="w-6 h-6 text-green-600 mt-1" />
              <div>
                <h3 className="font-semibold text-green-900 mb-1">Prochain cours</h3>
                <p className="text-green-800 font-medium">{nextSession.course_name}</p>
                <p className="text-green-700 text-sm">
                  {DAYS[nextSession.day_of_week - 1]} •{' '}
                  {nextSession.start_time?.substring(0,5)} - {nextSession.end_time?.substring(0,5)} •{' '}
                  {nextSession.room_name || 'Salle à définir'}
                </p>
                <p className="text-green-600 text-sm">👨‍🏫 {nextSession.teacher_name}</p>
                <p className="text-green-600 text-xs">📚 {nextSession.subject_name || nextSession.course_name}</p>
              </div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="bg-white rounded-lg shadow p-4 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4">
            {/* Week Filter */}
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700">Type de semaine:</label>
              <select
                value={weekFilter}
                onChange={(e) => setWeekFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {WEEK_TYPES.map(type => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="flex items-center gap-2">
            <button
              onClick={exportToPDF}
              className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition"
            >
              <Download className="w-4 h-4" />
              PDF
            </button>
            <button
              onClick={exportToICalendar}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
            >
              <Download className="w-4 h-4" />
              iCal
            </button>
          </div>
        </div>

        {/* Schedule Grid */}
        <div className="bg-white rounded-lg shadow overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full min-w-max">
              <thead>
                <tr className="bg-blue-600 text-white">
                  <th className="px-4 py-3 text-left font-semibold">Horaires</th>
                  {DAYS.map(day => (
                    <th key={day} className="px-4 py-3 text-center font-semibold">
                      {day}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {timeSlots.map((slot) => (
                  <tr key={slot.id} className="hover:bg-gray-50">
                    <td className="px-3 py-1.5 font-medium text-gray-700 bg-gray-50">
                      <div className="text-xs font-semibold">{slot.name}</div>
                      <div className="text-[10px] text-gray-500">
                        {slot.start_time.substring(0,5)} - {slot.end_time.substring(0,5)}
                      </div>
                    </td>
                    {DAYS.map((day, dayIndex) => {
                      const daySessions = getSessionsForDayAndTime(dayIndex, slot);
                      return (
                        <td key={day} className="px-1 py-1 align-top">
                          {daySessions.length === 0 ? (
                            <div className="text-center text-gray-400 text-xs py-3">-</div>
                          ) : (
                            <div className="space-y-1">
                              {daySessions.map((session) => (
                                <div
                                  key={session.id}
                                  className={`p-1.5 rounded-md border ${
                                    SESSION_TYPE_COLORS[session.session_type] ||
                                    'bg-gray-100 border-gray-300'
                                  } hover:shadow-md transition cursor-pointer`}
                                >
                                  <div className="font-semibold text-xs mb-0.5 truncate">
                                    {session.subject_name || session.course_name}
                                  </div>
                                  <div className="flex items-center gap-1 text-[10px] text-gray-700 mb-0.5">
                                    <User className="w-2.5 h-2.5 flex-shrink-0" />
                                    <span className="truncate">{session.teacher_name}</span>
                                  </div>
                                  {session.room_name && (
                                    <div className="flex items-center gap-1 text-[10px] text-gray-700 mb-0.5">
                                      <MapPin className="w-2.5 h-2.5 flex-shrink-0" />
                                      <span className="truncate">{session.room_name}</span>
                                    </div>
                                  )}
                                  <div className="text-[10px] font-medium mt-0.5 px-1 py-0.5 bg-white/50 rounded inline-block">
                                    {session.session_type}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Legend */}
        <div className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-gray-800 mb-3">Légende</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
            {Object.entries(SESSION_TYPE_COLORS).map(([type, colorClass]) => (
              <div key={type} className="flex items-center gap-2">
                <div className={`w-4 h-4 rounded border-2 ${colorClass}`}></div>
                <span className="text-sm text-gray-700">{type}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white rounded-lg shadow p-6 text-center">
            <BookOpen className="w-8 h-8 text-blue-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-gray-800">{sessions.length}</div>
            <div className="text-sm text-gray-600">Séances par semaine</div>
          </div>
          <div className="bg-white rounded-lg shadow p-6 text-center">
            <Clock className="w-8 h-8 text-green-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-gray-800">
              {(sessions.length * 1.5).toFixed(1)}h
            </div>
            <div className="text-sm text-gray-600">Heures de cours</div>
          </div>
          <div className="bg-white rounded-lg shadow p-6 text-center">
            <User className="w-8 h-8 text-purple-600 mx-auto mb-2" />
            <div className="text-2xl font-bold text-gray-800">
              {new Set(sessions.map(s => s.teacher_id)).size}
            </div>
            <div className="text-sm text-gray-600">Enseignants</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default StudentScheduleView;
