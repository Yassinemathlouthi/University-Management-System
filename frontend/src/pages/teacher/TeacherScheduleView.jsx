import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Calendar,
  Clock,
  MapPin,
  Users,
  BookOpen,
  Loader,
  Download,
  BarChart3,
  AlertCircle,
  TrendingUp,
  RefreshCw,
  ClipboardCheck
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

function TeacherScheduleView() {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [sessions, setSessions] = useState([]);
  const [timeSlots, setTimeSlots] = useState([]);
  const [teacherInfo, setTeacherInfo] = useState(null);
  const [weekFilter, setWeekFilter] = useState('all');
  const [workload, setWorkload] = useState(null);
  const [autoRefresh, setAutoRefresh] = useState(true);

  useEffect(() => {
    loadTeacherSchedule();
    // Use standard time slots instead of loading from API
    setTimeSlots(STANDARD_TIME_SLOTS);
  }, [weekFilter]);

  // Auto-refresh schedule every 30 seconds when autoRefresh is enabled
  useEffect(() => {
    if (!autoRefresh) return;

    const refreshInterval = setInterval(() => {
      loadTeacherSchedule();
    }, 30000); // Refresh every 30 seconds

    return () => clearInterval(refreshInterval);
  }, [autoRefresh, weekFilter]);

  const loadTeacherSchedule = async () => {
    // Don't show loading spinner on auto-refresh
    if (sessions.length === 0) {
      setLoading(true);
    }
    setError(null);
    try {
      const token = localStorage.getItem('accessToken');
      const user = JSON.parse(localStorage.getItem('user'));

      if (!user || !user.id) {
        throw new Error('User information not found');
      }

      setTeacherInfo(user);

      // Get teacher's schedule sessions
      const sessionsResponse = await axios.get(
        `${API_URL}/api/schedules/admin/sessions?teacher=${user.id}`,
        {
          headers: { 'Authorization': `Bearer ${token}` }
        }
      );

      let filteredSessions = sessionsResponse.data || [];

      // Apply week type filter
      if (weekFilter !== 'all') {
        filteredSessions = filteredSessions.filter(
          session => session.week_type === weekFilter || session.week_type === 'both'
        );
      }

      setSessions(filteredSessions);
      calculateWorkload(filteredSessions);
    } catch (err) {
      console.error('Error loading schedule:', err);
      setError(err.response?.data?.message || 'Erreur lors du chargement de l\'emploi du temps');
      if (sessions.length === 0) {
        toast.error('Impossible de charger votre emploi du temps');
      }
    } finally {
      setLoading(false);
    }
  };

  // Removed loadTimeSlots - now using STANDARD_TIME_SLOTS constant

  const calculateWorkload = (sessionsList) => {
    const totalHours = sessionsList.length * 1.5; // Each session is 1.5 hours
    const hoursPerDay = {};
    const sessionsByType = {};

    sessionsList.forEach(session => {
      // Hours per day
      if (!hoursPerDay[session.day_of_week]) {
        hoursPerDay[session.day_of_week] = 0;
      }
      hoursPerDay[session.day_of_week] += 1.5;

      // Sessions by type
      if (!sessionsByType[session.session_type]) {
        sessionsByType[session.session_type] = 0;
      }
      sessionsByType[session.session_type]++;
    });

    const maxHoursPerDay = Math.max(...Object.values(hoursPerDay), 0);
    const uniqueGroups = new Set(sessionsList.map(s => s.group_id)).size;
    const uniqueCourses = new Set(sessionsList.map(s => s.course_id)).size;

    setWorkload({
      totalHours,
      maxHoursPerDay,
      uniqueGroups,
      uniqueCourses,
      hoursPerDay,
      sessionsByType
    });
  };

  const getSessionsForDayAndTime = (dayIndex, timeSlot) => {
    return sessions.filter(session => {
      if (session.day_of_week !== dayIndex + 1) return false;
      // Match by time range - session must overlap with the time slot
      return session.start_time >= timeSlot.start_time && session.start_time < timeSlot.end_time;
    });
  };

  const handleSessionClick = (session, dayIndex) => {
    // Calculate the actual date for this session
    const today = new Date();
    const currentDay = today.getDay(); // 0 = Sunday, 1 = Monday
    const targetDay = dayIndex + 1; // Convert to 1 = Monday
    
    // Calculate days difference
    let daysDiff = targetDay - (currentDay === 0 ? 7 : currentDay);
    if (daysDiff < 0) daysDiff += 7;
    
    const sessionDate = new Date(today);
    sessionDate.setDate(today.getDate() + daysDiff);
    
    navigate('/teacher/attendance', {
      state: {
        sessionId: session.id,
        sessionDate: sessionDate.toISOString().split('T')[0],
        groupId: session.group_id,
        groupName: session.group_name,
        subjectName: session.subject_name || session.course_name,
        subjectCode: session.subject_code,
        startTime: session.start_time,
        endTime: session.end_time,
        roomName: session.room_name,
        sessionType: session.session_type
      }
    });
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

  const exportToPDF = () => {
    try {
      const doc = new jsPDF('l', 'mm', 'a4'); // Landscape orientation
      
      // Add header
      doc.setFontSize(18);
      doc.setFont('helvetica', 'bold');
      doc.text('Emploi du Temps - Enseignant', 14, 15);
      
      // Add teacher info
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      if (teacherInfo) {
        doc.text(`${teacherInfo.first_name} ${teacherInfo.last_name}`, 14, 22);
      }
      doc.text(`Généré le: ${new Date().toLocaleDateString('fr-FR')}`, 14, 28);
      doc.text(`Type de semaine: ${WEEK_TYPES.find(t => t.value === weekFilter)?.label || 'Toutes'}`, 14, 34);
      
      // Prepare table data
      const tableData = [];
      
      timeSlots.forEach(slot => {
        const row = [`${slot.name}\n${slot.start_time}-${slot.end_time}`];
        
        DAYS.forEach((day, dayIndex) => {
          const daySessions = getSessionsForDayAndTime(dayIndex, slot);
          if (daySessions.length === 0) {
            row.push('-');
          } else {
            const sessionText = daySessions.map(s => 
              `${s.subject_name || s.course_name || 'Matière'}\n${s.group_name || ''}\n${s.room_name && s.room_name !== 'null' ? s.room_name : ''}\n${s.session_type || ''}`
            ).join('\n\n');
            row.push(sessionText);
          }
        });
        
        tableData.push(row);
      });
      
      // Add table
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
          fillColor: [22, 163, 183],
          textColor: 255,
          fontStyle: 'bold',
          halign: 'center'
        },
        columnStyles: {
          0: { cellWidth: 30, fontStyle: 'bold', fillColor: [240, 240, 240] }
        },
        margin: { left: 10, right: 10 }
      });
      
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
      const filename = `emploi_temps_${teacherInfo?.first_name || 'enseignant'}_${new Date().toISOString().split('T')[0]}.pdf`;
      doc.save(filename);
      
      toast.success('Emploi du temps exporté en PDF');
    } catch (error) {
      console.error('Error exporting PDF:', error);
      toast.error('Erreur lors de l\'export PDF');
    }
  };

  const exportToICalendar = () => {
    toast.success('Export iCal en développement');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-cyan-600 mx-auto mb-4" />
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
            onClick={loadTeacherSchedule}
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
        <div className="bg-gradient-to-r from-cyan-600 to-blue-600 rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Mon Emploi du Temps</h1>
              {teacherInfo && (
                <p className="text-cyan-100">
                  {teacherInfo.first_name} {teacherInfo.last_name}
                </p>
              )}
            </div>
            <Calendar className="w-16 h-16 opacity-80" />
          </div>
        </div>

        {/* Workload Summary */}
        {workload && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center gap-3 mb-2">
                <Clock className="w-6 h-6 text-blue-600" />
                <span className="text-gray-600 text-sm">Heures/semaine</span>
              </div>
              <div className="text-3xl font-bold text-gray-800">{workload.totalHours}h</div>
            </div>
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center gap-3 mb-2">
                <TrendingUp className="w-6 h-6 text-green-600" />
                <span className="text-gray-600 text-sm">Pic journalier</span>
              </div>
              <div className="text-3xl font-bold text-gray-800">{workload.maxHoursPerDay}h</div>
            </div>
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center gap-3 mb-2">
                <Users className="w-6 h-6 text-purple-600" />
                <span className="text-gray-600 text-sm">Groupes</span>
              </div>
              <div className="text-3xl font-bold text-gray-800">{workload.uniqueGroups}</div>
            </div>
            <div className="bg-white rounded-lg shadow p-6">
              <div className="flex items-center gap-3 mb-2">
                <BookOpen className="w-6 h-6 text-orange-600" />
                <span className="text-gray-600 text-sm">Cours différents</span>
              </div>
              <div className="text-3xl font-bold text-gray-800">{workload.uniqueCourses}</div>
            </div>
          </div>
        )}

        {/* Next Session Card */}
        {nextSession && (
          <div className="bg-cyan-50 border-l-4 border-cyan-500 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Clock className="w-6 h-6 text-cyan-600 mt-1" />
              <div>
                <h3 className="font-semibold text-cyan-900 mb-1">Prochain cours</h3>
                <p className="text-cyan-800 font-medium">{nextSession.subject_name || nextSession.course_name}</p>
                <p className="text-cyan-700 text-sm">
                  {DAYS[nextSession.day_of_week - 1]} •{' '}
                  {nextSession.start_time?.substring(0, 5)} - {nextSession.end_time?.substring(0, 5)} •{' '}
                  {nextSession.room_name && nextSession.room_name !== 'null' ? nextSession.room_name : 'Salle à définir'}
                </p>
                <p className="text-cyan-600 text-sm">👥 {nextSession.group_name}</p>
              </div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="bg-white rounded-lg shadow p-4 flex items-center justify-between flex-wrap gap-4">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-gray-700">Type de semaine:</label>
              <select
                value={weekFilter}
                onChange={(e) => setWeekFilter(e.target.value)}
                className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent"
              >
                {WEEK_TYPES.map(type => (
                  <option key={type.value} value={type.value}>
                    {type.label}
                  </option>
                ))}
              </select>
            </div>
            
            <div className="flex items-center gap-2">
              <button
                onClick={() => loadTeacherSchedule()}
                className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition"
                title="Actualiser l'emploi du temps"
              >
                <RefreshCw className="w-4 h-4" />
                Actualiser
              </button>
              
              <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoRefresh}
                  onChange={(e) => setAutoRefresh(e.target.checked)}
                  className="rounded border-gray-300 text-cyan-600 focus:ring-cyan-500"
                />
                <span>Auto-actualisation (30s)</span>
              </label>
            </div>
          </div>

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
              className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition"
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
                <tr className="bg-cyan-600 text-white">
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
                                  onClick={() => handleSessionClick(session, dayIndex)}
                                  className={`w-full p-1.5 rounded-md border ${
                                    SESSION_TYPE_COLORS[session.session_type] ||
                                    'bg-gray-100 border-gray-300'
                                  } hover:shadow-md hover:scale-[1.02] transition-all cursor-pointer group relative`}
                                  title="Cliquer pour marquer les présences"
                                >
                                  {/* Quick action badge */}
                                  <div className="absolute top-1 right-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                    <ClipboardCheck className="w-3 h-3 text-gray-600" />
                                  </div>
                                  
                                  <div className="font-semibold text-xs mb-0.5 pr-4 truncate">
                                    {session.subject_name || session.course_name || 'Matière'}
                                  </div>
                                  <div className="flex items-center gap-1 text-[10px] text-gray-700 mb-0.5">
                                    <Users className="w-2.5 h-2.5 flex-shrink-0" />
                                    <span className="truncate">{session.group_name || 'Groupe'}</span>
                                  </div>
                                  {session.room_name && session.room_name !== 'null' && (
                                    <div className="flex items-center gap-1 text-[10px] text-gray-700 mb-0.5">
                                      <MapPin className="w-2.5 h-2.5 flex-shrink-0" />
                                      <span className="truncate">{session.room_code || session.room_name}</span>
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

        {/* Workload Distribution */}
        {workload && (
          <div className="bg-white rounded-lg shadow p-6">
            <h3 className="font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <BarChart3 className="w-5 h-5" />
              Répartition de la charge
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Hours per day */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-3">Heures par jour</h4>
                <div className="space-y-2">
                  {DAYS.map((day, index) => (
                    <div key={day} className="flex items-center gap-3">
                      <span className="text-sm text-gray-600 w-20">{day}</span>
                      <div className="flex-1 bg-gray-200 rounded-full h-6 overflow-hidden">
                        <div
                          className="bg-cyan-500 h-full rounded-full flex items-center justify-end px-2"
                          style={{
                            width: `${((workload.hoursPerDay[index + 1] || 0) / 10) * 100}%`
                          }}
                        >
                          {workload.hoursPerDay[index + 1] > 0 && (
                            <span className="text-xs text-white font-medium">
                              {workload.hoursPerDay[index + 1]}h
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Sessions by type */}
              <div>
                <h4 className="text-sm font-medium text-gray-700 mb-3">Séances par type</h4>
                <div className="space-y-2">
                  {Object.entries(workload.sessionsByType).map(([type, count]) => (
                    <div key={type} className="flex items-center gap-3">
                      <span className="text-sm text-gray-600 w-24">{type}</span>
                      <div className="flex-1 bg-gray-200 rounded-full h-6 overflow-hidden">
                        <div
                          className={`h-full rounded-full flex items-center justify-end px-2 ${
                            SESSION_TYPE_COLORS[type]?.replace('border-', 'bg-').split(' ')[0] ||
                            'bg-gray-400'
                          }`}
                          style={{ width: `${(count / sessions.length) * 100}%` }}
                        >
                          <span className="text-xs font-medium">{count}</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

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
      </div>
    </div>
  );
}

export default TeacherScheduleView;
