import React, { useState, useEffect } from 'react';
import {
  Award,
  TrendingUp,
  BookOpen,
  Calendar,
  Filter,
  AlertCircle,
  Loader,
  CheckCircle,
  XCircle,
  Trophy
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const MyGrades = () => {
  const [gradesOverview, setGradesOverview] = useState([]);
  const [selectedSemester, setSelectedSemester] = useState(null);
  const [semesterGrades, setSemesterGrades] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);

  useEffect(() => {
    fetchGradesOverview();
  }, []);

  const fetchGradesOverview = async () => {
    setIsLoading(true);
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (!user || !user.id) {
        throw new Error('User not found');
      }

      const response = await api.get(`/api/students/${user.id}/grades/overview`);
      setGradesOverview(response.data.semesters || []);
    } catch (err) {
      console.error('Error fetching grades overview:', err);
      toast.error('Impossible de charger vos notes');
    } finally {
      setIsLoading(false);
    }
  };

  const fetchSemesterGrades = async (year, semester) => {
    setIsLoadingDetails(true);
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      const response = await api.get(`/api/students/${user.id}/grades/semester/${year}/${semester}`);
      setSemesterGrades(response.data.grades || []);
      setSelectedSemester({ year, semester });
    } catch (err) {
      console.error('Error fetching semester grades:', err);
      toast.error('Impossible de charger les notes du semestre');
    } finally {
      setIsLoadingDetails(false);
    }
  };

  const getGradeColor = (grade) => {
    if (grade >= 16) return 'text-green-600';
    if (grade >= 14) return 'text-blue-600';
    if (grade >= 12) return 'text-yellow-600';
    if (grade >= 10) return 'text-orange-600';
    return 'text-red-600';
  };

  const getGradeBgColor = (grade) => {
    if (grade >= 16) return 'bg-green-50 border-green-200';
    if (grade >= 14) return 'bg-blue-50 border-blue-200';
    if (grade >= 12) return 'bg-yellow-50 border-yellow-200';
    if (grade >= 10) return 'bg-orange-50 border-orange-200';
    return 'bg-red-50 border-red-200';
  };

  const calculateOverallAverage = () => {
    if (gradesOverview.length === 0) return null;
    const sum = gradesOverview.reduce((acc, sem) => acc + parseFloat(sem.average), 0);
    return (sum / gradesOverview.length).toFixed(2);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-[#005B9A] mx-auto mb-4" />
          <p className="text-gray-600">Chargement de vos notes...</p>
        </div>
      </div>
    );
  }

  const overallAverage = calculateOverallAverage();

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Mes Notes</h1>
              <p className="text-blue-100">Consultez vos résultats académiques par semestre</p>
            </div>
            {overallAverage && (
              <div className="bg-white/20 backdrop-blur-sm rounded-lg px-6 py-4">
                <p className="text-xs text-blue-100 mb-1">Moyenne Générale</p>
                <p className="text-3xl font-bold">{overallAverage}</p>
                <p className="text-xs text-blue-100 mt-1">/ 20</p>
              </div>
            )}
          </div>
        </div>

        {/* Semesters Overview */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h2 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
            <Trophy className="w-6 h-6 text-[#005B9A]" />
            Résultats par Semestre
          </h2>

          {gradesOverview.length === 0 ? (
            <div className="text-center py-12">
              <AlertCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <p className="text-gray-500">Aucune note disponible pour le moment</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {gradesOverview.map((semester, index) => {
                const avg = parseFloat(semester.average);
                const isPassing = avg >= 10;

                return (
                  <div
                    key={index}
                    onClick={() => fetchSemesterGrades(semester.year, semester.semester)}
                    className={`border-2 rounded-lg p-6 cursor-pointer transition-all hover:shadow-lg ${
                      selectedSemester?.year === semester.year && selectedSemester?.semester === semester.semester
                        ? 'border-[#005B9A] bg-blue-50'
                        : 'border-gray-200 hover:border-[#005B9A]'
                    }`}
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h3 className="font-bold text-gray-900 text-lg">
                          Année {semester.year} - S{semester.semester}
                        </h3>
                        <p className="text-sm text-gray-600 mt-1">
                          {semester.courseCount} matière{semester.courseCount > 1 ? 's' : ''}
                        </p>
                      </div>
                      {isPassing ? (
                        <CheckCircle className="w-6 h-6 text-green-500" />
                      ) : (
                        <XCircle className="w-6 h-6 text-red-500" />
                      )}
                    </div>

                    <div className="flex items-end justify-between">
                      <div>
                        <p className="text-xs text-gray-500 mb-1">Moyenne</p>
                        <p className={`text-3xl font-bold ${getGradeColor(avg)}`}>
                          {avg.toFixed(2)}
                        </p>
                      </div>
                      <div className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        isPassing ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                      }`}>
                        {isPassing ? 'Validé' : 'Non validé'}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Detailed Semester Grades */}
        {selectedSemester && (
          <div className="bg-white rounded-xl shadow-md overflow-hidden">
            <div className="bg-gradient-to-r from-gray-50 to-gray-100 px-6 py-4 border-b">
              <h2 className="text-xl font-bold text-gray-900">
                Détails - Année {selectedSemester.year} Semestre {selectedSemester.semester}
              </h2>
            </div>

            <div className="p-6">
              {isLoadingDetails ? (
                <div className="text-center py-12">
                  <Loader className="w-12 h-12 animate-spin text-[#005B9A] mx-auto mb-4" />
                  <p className="text-gray-600">Chargement des notes...</p>
                </div>
              ) : semesterGrades.length === 0 ? (
                <div className="text-center py-12">
                  <AlertCircle className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-500">Aucune note pour ce semestre</p>
                </div>
              ) : (
                <div className="space-y-4">
                  {semesterGrades.map((grade, index) => (
                    <div
                      key={index}
                      className={`border-2 rounded-lg p-4 ${getGradeBgColor(grade.gradeValue)}`}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <h3 className="font-bold text-gray-900 mb-1">{grade.courseName}</h3>
                          <div className="flex items-center gap-4 text-sm text-gray-600">
                            <span>Type: {grade.gradeType}</span>
                            {grade.coefficient && (
                              <span>Coefficient: {grade.coefficient}</span>
                            )}
                            <span className="text-xs text-gray-500">
                              {new Date(grade.gradeDate).toLocaleDateString('fr-FR')}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <p className={`text-4xl font-bold ${getGradeColor(grade.gradeValue)}`}>
                            {grade.gradeValue}
                          </p>
                          <p className="text-sm text-gray-500">/ 20</p>
                        </div>
                      </div>
                      {grade.comments && (
                        <div className="mt-3 pt-3 border-t border-gray-200">
                          <p className="text-sm text-gray-700 italic">"{grade.comments}"</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Grade Scale Legend */}
        <div className="bg-white rounded-xl shadow-md p-6">
          <h3 className="font-semibold text-gray-900 mb-4">Échelle de notation</h3>
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-green-500 rounded"></div>
              <span className="text-sm text-gray-700">16-20: Excellent</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-blue-500 rounded"></div>
              <span className="text-sm text-gray-700">14-16: Bien</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-yellow-500 rounded"></div>
              <span className="text-sm text-gray-700">12-14: Assez bien</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-orange-500 rounded"></div>
              <span className="text-sm text-gray-700">10-12: Passable</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 bg-red-500 rounded"></div>
              <span className="text-sm text-gray-700">0-10: Insuffisant</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default MyGrades;
