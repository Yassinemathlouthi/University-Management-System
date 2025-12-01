import React, { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  MapPin,
  BookOpen,
  User,
  Filter,
  AlertCircle,
  Loader,
  ChevronLeft,
  ChevronRight
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const MySchedule = () => {
  const [schedule, setSchedule] = useState([]);
  const [currentSemester, setCurrentSemester] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedWeek, setSelectedWeek] = useState(0); // 0 = current week

  const daysOfWeek = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
  const timeSlots = [
    '08:00', '09:00', '10:00', '11:00', '12:00', '13:00', 
    '14:00', '15:00', '16:00', '17:00', '18:00'
  ];

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (!user || !user.id) {
        throw new Error('User not found');
      }

      // Fetch current semester and schedule
      const [semesterResponse, scheduleResponse] = await Promise.all([
        api.get(`/api/students/${user.id}/current-semester`),
        api.get(`/api/students/${user.id}/schedule`)
      ]);

      setCurrentSemester(semesterResponse.data);
      setSchedule(scheduleResponse.data.schedule || []);
    } catch (err) {
      console.error('Error fetching schedule:', err);
      toast.error('Impossible de charger votre emploi du temps');
    } finally {
      setIsLoading(false);
    }
  };

  const getScheduleForDay = (dayIndex) => {
    return schedule.filter(item => item.dayOfWeek === dayIndex + 1);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-[#005B9A] mx-auto mb-4" />
          <p className="text-gray-600">Chargement de votre emploi du temps...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Mon Emploi du Temps</h1>
              {currentSemester && (
                <p className="text-blue-100">
                  Année {currentSemester.academicYear} - Semestre {currentSemester.semesterNumber} ({currentSemester.code})
                </p>
              )}
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg p-4">
              <Calendar className="w-8 h-8" />
            </div>
          </div>
        </div>

        {/* Semester Info */}
        {currentSemester && (
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-bold text-gray-900 mb-2">{currentSemester.name}</h2>
                <div className="flex items-center gap-4 text-sm text-gray-600">
                  <div className="flex items-center gap-2">
                    <Calendar className="w-4 h-4" />
                    <span>
                      {new Date(currentSemester.startDate).toLocaleDateString('fr-FR')} - {new Date(currentSemester.endDate).toLocaleDateString('fr-FR')}
                    </span>
                  </div>
                  <div className={`px-3 py-1 rounded-full text-xs font-semibold ${
                    currentSemester.isActive ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-700'
                  }`}>
                    {currentSemester.isActive ? 'En cours' : 'Terminé'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Schedule Grid */}
        <div className="bg-white rounded-xl shadow-md overflow-hidden">
          <div className="p-6">
            {schedule.length === 0 ? (
              <div className="text-center py-12">
                <AlertCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">Aucun cours programmé pour ce semestre</p>
              </div>
            ) : (
              <div className="space-y-6">
                {daysOfWeek.map((day, dayIndex) => {
                  const daySchedule = getScheduleForDay(dayIndex);
                  if (daySchedule.length === 0) return null;

                  return (
                    <div key={day} className="border-b border-gray-200 last:border-0 pb-6 last:pb-0">
                      <h3 className="text-lg font-bold text-gray-900 mb-4 flex items-center gap-2">
                        <div className="w-1 h-6 bg-[#005B9A] rounded"></div>
                        {day}
                      </h3>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {daySchedule.map((item, index) => (
                          <div
                            key={index}
                            className="border border-gray-200 rounded-lg p-4 hover:shadow-md hover:border-[#005B9A] transition-all"
                          >
                            <div className="flex items-start justify-between mb-3">
                              <div className="flex items-center gap-2 text-[#005B9A] font-semibold">
                                <Clock className="w-4 h-4" />
                                <span>{item.startTime} - {item.endTime}</span>
                              </div>
                              <span className={`px-2 py-1 text-xs rounded-full font-medium ${
                                item.type === 'cours' ? 'bg-blue-100 text-blue-700' :
                                item.type === 'td' ? 'bg-green-100 text-green-700' :
                                item.type === 'tp' ? 'bg-purple-100 text-purple-700' :
                                'bg-gray-100 text-gray-700'
                              }`}>
                                {item.type?.toUpperCase() || 'COURS'}
                              </span>
                            </div>

                            <h4 className="font-bold text-gray-900 mb-2">{item.courseName || item.subjectName}</h4>
                            
                            {item.teacherName && (
                              <div className="flex items-center gap-2 text-sm text-gray-600 mb-2">
                                <User className="w-4 h-4" />
                                <span>{item.teacherName}</span>
                              </div>
                            )}

                            {item.roomName && (
                              <div className="flex items-center gap-2 text-sm text-gray-600">
                                <MapPin className="w-4 h-4" />
                                <span>{item.roomName}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Legend */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h3 className="font-semibold text-gray-900 mb-3">Légende</h3>
          <div className="flex flex-wrap gap-4">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-blue-100 border border-blue-300 rounded"></div>
              <span className="text-sm text-gray-700">Cours Magistral</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-green-100 border border-green-300 rounded"></div>
              <span className="text-sm text-gray-700">Travaux Dirigés (TD)</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-purple-100 border border-purple-300 rounded"></div>
              <span className="text-sm text-gray-700">Travaux Pratiques (TP)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MySchedule;
