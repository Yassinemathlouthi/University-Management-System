import React, { useState, useEffect } from 'react';
import { 
  Users, 
  BookOpen, 
  Building2, 
  GraduationCap, 
  UserCircle, 
  Mail, 
  Calendar,
  AlertCircle,
  Loader,
  Award,
  Hash,
  FileText,
  CheckCircle,
  Clock,
  Star,
  TrendingUp
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const MyClass = () => {
  const [classInfo, setClassInfo] = useState(null);
  const [academicProfile, setAcademicProfile] = useState(null);
  const [subjectTeachers, setSubjectTeachers] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    fetchAllData();
  }, []);

  const fetchAllData = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (!user || !user.id) {
        throw new Error('Utilisateur non trouvé. Veuillez vous reconnecter.');
      }

      // Fetch class info, academic profile, and subject teachers with graceful error handling
      const [classResponse, academicResponse, subjectTeachersResponse] = await Promise.allSettled([
        api.get(`/api/students/${user.id}/my-class`),
        api.get(`/api/students/${user.id}/academic-profile`),
        api.get(`/api/students/${user.id}/subject-teachers`)
      ]);

      // Handle class info response
      if (classResponse.status === 'fulfilled') {
        setClassInfo(classResponse.value.data);
      } else {
        console.error('Class info error:', classResponse.reason);
        setClassInfo({ 
          hasGroup: false, 
          message: 'Impossible de charger vos informations de groupe. Veuillez contacter l\'administration.' 
        });
      }

      // Handle academic profile response with defaults
      if (academicResponse.status === 'fulfilled') {
        setAcademicProfile(academicResponse.value.data);
      } else {
        console.error('Academic profile error:', academicResponse.reason);
        setAcademicProfile({
          year: 1,
          semester: 1,
          specialty: { code: 'N/A', name: 'Non assigné', isCommonYear: false },
          department: { code: 'N/A', name: 'Non assigné' },
          canChooseSpecialty: false,
          isInPFE: false,
          pfeStatus: 'none'
        });
      }

      // Handle subject teachers response
      if (subjectTeachersResponse.status === 'fulfilled') {
        setSubjectTeachers(subjectTeachersResponse.value.data.subjects || []);
      } else {
        console.error('Subject teachers error:', subjectTeachersResponse.reason);
        setSubjectTeachers([]);
      }

    } catch (err) {
      console.error('Error fetching data:', err);
      setError(err.message || 'Erreur lors du chargement des informations');
      toast.error('Erreur lors du chargement des informations');
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-[#005B9A] mx-auto mb-4" />
          <p className="text-gray-600">Chargement de vos informations...</p>
        </div>
      </div>
    );
  }

  if (error || !classInfo) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <div className="text-center max-w-md">
          <AlertCircle className="w-16 h-16 text-red-500 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Erreur</h2>
          <p className="text-gray-600">{error || 'Impossible de charger les informations'}</p>
        </div>
      </div>
    );
  }

  if (!classInfo.hasGroup) {
    return (
      <div className="flex items-center justify-center min-h-screen p-4">
        <div className="text-center max-w-md">
          <Users className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-gray-800 mb-2">Pas encore de classe</h2>
          <p className="text-gray-600">
            {classInfo.message || 'Vous n\'êtes pas encore assigné à un groupe.'}
          </p>
          <p className="text-sm text-gray-500 mt-4">
            Veuillez contacter l'administration pour plus d'informations.
          </p>
        </div>
      </div>
    );
  }

  const { group, teacher, classmates, assignedAt } = classInfo;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Ma Classe</h1>
              <p className="text-blue-100">Informations académiques et groupe</p>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-lg px-4 py-2">
              <p className="text-xs text-blue-100">Assigné le</p>
              <p className="font-semibold">
                {new Date(assignedAt).toLocaleDateString('fr-FR', {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric'
                })}
              </p>
            </div>
          </div>
        </div>

        {/* Academic Profile Cards */}
        {academicProfile && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Specialty Card */}
            <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-purple-500">
              <div className="flex items-center gap-3 mb-3">
                <div className="bg-purple-100 p-3 rounded-lg">
                  <GraduationCap className="w-6 h-6 text-purple-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Spécialité</p>
                  <p className="font-bold text-gray-900">{academicProfile.specialty.code}</p>
                </div>
              </div>
              <p className="text-sm text-gray-600">{academicProfile.specialty.name}</p>
              <div className="mt-2 flex items-center gap-1 text-xs text-gray-500">
                <Building2 className="w-3 h-3" />
                <span>{academicProfile.department.name}</span>
              </div>
            </div>

            {/* Current Semester Card */}
            <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-blue-500">
              <div className="flex items-center gap-3 mb-3">
                <div className="bg-blue-100 p-3 rounded-lg">
                  <BookOpen className="w-6 h-6 text-blue-600" />
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Année/Semestre</p>
                  <p className="font-bold text-gray-900">
                    Année {academicProfile.currentYear} - S{academicProfile.currentSemester}
                  </p>
                </div>
              </div>
              <p className="text-sm text-gray-600">
                {academicProfile.currentYear === 1 ? 'Tronc Commun' : 
                 academicProfile.currentYear === 2 ? 'Deuxième Année' :
                 academicProfile.currentYear === 3 ? 'Troisième Année' : 
                 `Année ${academicProfile.currentYear}`}
              </p>
            </div>

            {/* PFE Status Card */}
            <div className={`bg-white rounded-xl shadow-md p-6 border-l-4 ${
              academicProfile.pfeStatus === 'completed' ? 'border-green-500' :
              academicProfile.pfeStatus === 'in_progress' ? 'border-yellow-500' :
              academicProfile.pfeStatus === 'approved' ? 'border-blue-500' :
              'border-gray-300'
            }`}>
              <div className="flex items-center gap-3 mb-3">
                <div className={`p-3 rounded-lg ${
                  academicProfile.pfeStatus === 'completed' ? 'bg-green-100' :
                  academicProfile.pfeStatus === 'in_progress' ? 'bg-yellow-100' :
                  academicProfile.pfeStatus === 'approved' ? 'bg-blue-100' :
                  'bg-gray-100'
                }`}>
                  {academicProfile.pfeStatus === 'completed' ? (
                    <CheckCircle className="w-6 h-6 text-green-600" />
                  ) : academicProfile.isInPFEPeriod ? (
                    <FileText className="w-6 h-6 text-yellow-600" />
                  ) : (
                    <Clock className="w-6 h-6 text-gray-400" />
                  )}
                </div>
                <div>
                  <p className="text-xs text-gray-500 uppercase tracking-wide">Statut PFE</p>
                  <p className="font-bold text-gray-900">
                    {academicProfile.pfeStatus === 'completed' ? 'Terminé' :
                     academicProfile.pfeStatus === 'defense_scheduled' ? 'Soutenance programmée' :
                     academicProfile.pfeStatus === 'approved' ? 'Approuvé' :
                     academicProfile.pfeStatus === 'proposed' ? 'En attente' :
                     academicProfile.isInPFEPeriod ? 'Période PFE' :
                     'Pas encore'}
                  </p>
                </div>
              </div>
              {academicProfile.isInPFEPeriod && (
                <p className="text-sm text-gray-600">
                  {academicProfile.pfeStatus === 'completed' ? '✅ PFE complété avec succès' :
                   academicProfile.pfeStatus ? 'PFE en cours' :
                   'Vous pouvez soumettre une proposition'}
                </p>
              )}
            </div>
          </div>
        )}

        {/* Main Info Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4">
          {/* Group Card */}
          <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-green-500">
            <div className="flex items-center gap-3 mb-3">
              <div className="bg-green-100 p-3 rounded-lg">
                <Users className="w-6 h-6 text-green-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Groupe</p>
                <p className="font-bold text-gray-900">{group.name}</p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-sm text-gray-600">
              <div className="flex items-center gap-1">
                <Hash className="w-4 h-4" />
                <span>{group.level}</span>
              </div>
              <div className="flex items-center gap-1">
                <Award className="w-4 h-4" />
                <span>Code: {group.code}</span>
              </div>
            </div>
          </div>

          {/* Student Count Card */}
          <div className="bg-white rounded-xl shadow-md p-6 border-l-4 border-orange-500">
            <div className="flex items-center gap-3 mb-3">
              <div className="bg-orange-100 p-3 rounded-lg">
                <Users className="w-6 h-6 text-orange-600" />
              </div>
              <div>
                <p className="text-xs text-gray-500 uppercase tracking-wide">Camarades</p>
                <p className="font-bold text-gray-900">
                  {group.studentCount} étudiants
                </p>
              </div>
            </div>
            <p className="text-sm text-gray-600">
              Vous faites partie de ce groupe depuis le {new Date(assignedAt).toLocaleDateString('fr-FR', {
                day: 'numeric',
                month: 'long',
                year: 'numeric'
              })}
            </p>
          </div>
        </div>

        {/* Teacher Card */}
        {teacher && (
          <div className="bg-white rounded-xl shadow-md p-6">
            <div className="flex items-center gap-4">
              <div className="bg-gradient-to-br from-[#005B9A] to-[#007ACC] p-4 rounded-full">
                <UserCircle className="w-8 h-8 text-white" />
              </div>
              <div className="flex-1">
                <p className="text-sm text-gray-500 mb-1">Enseignant Responsable</p>
                <h3 className="text-xl font-bold text-gray-900">
                  {teacher.firstName} {teacher.lastName}
                </h3>
                <div className="flex items-center gap-2 text-gray-600 mt-2">
                  <Mail className="w-4 h-4" />
                  <a href={`mailto:${teacher.email}`} className="text-[#005B9A] hover:underline">
                    {teacher.email}
                  </a>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Classmates Section */}
        <div className="bg-white rounded-xl shadow-md overflow-hidden">
          <div className="bg-gradient-to-r from-gray-50 to-gray-100 px-6 py-4 border-b">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Users className="w-6 h-6 text-[#005B9A]" />
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Mes Camarades de Classe</h2>
                  <p className="text-sm text-gray-600">
                    {classmates.length} étudiant{classmates.length > 1 ? 's' : ''} dans votre groupe
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="p-6">
            {classmates.length === 0 ? (
              <div className="text-center py-12">
                <Users className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                <p className="text-gray-500">Vous êtes le seul étudiant dans ce groupe pour le moment</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {classmates.map((classmate) => (
                  <div
                    key={classmate.id}
                    className="border border-gray-200 rounded-lg p-4 hover:shadow-md hover:border-[#005B9A] transition-all"
                  >
                    <div className="flex items-start gap-3">
                      <div className="bg-gradient-to-br from-blue-100 to-blue-200 p-3 rounded-full">
                        <UserCircle className="w-6 h-6 text-[#005B9A]" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-semibold text-gray-900 truncate">
                          {classmate.firstName} {classmate.lastName}
                        </h3>
                        <div className="flex items-center gap-2 mt-1 text-sm text-gray-600">
                          <Mail className="w-3 h-3 flex-shrink-0" />
                          <span className="truncate">{classmate.email}</span>
                        </div>
                        <div className="flex items-center gap-2 mt-2 text-xs text-gray-500">
                          <Calendar className="w-3 h-3" />
                          <span>
                            Rejoint le {new Date(classmate.joinedAt).toLocaleDateString('fr-FR', {
                              day: 'numeric',
                              month: 'short'
                            })}
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Teachers by Subject Section */}
        {subjectTeachers.length > 0 && (
          <div className="bg-white rounded-xl shadow-md overflow-hidden">
            <div className="bg-gradient-to-r from-gray-50 to-gray-100 px-6 py-4 border-b">
              <div className="flex items-center gap-3">
                <BookOpen className="w-6 h-6 text-[#005B9A]" />
                <div>
                  <h2 className="text-xl font-bold text-gray-900">Enseignants par Matière</h2>
                  <p className="text-sm text-gray-600">
                    {subjectTeachers.length} matière{subjectTeachers.length > 1 ? 's' : ''} enseignée{subjectTeachers.length > 1 ? 's' : ''}
                  </p>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="bg-gray-50 border-b">
                  <tr>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Code
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Matière
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Enseignant
                    </th>
                    <th className="px-6 py-3 text-left text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Contact
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Crédits
                    </th>
                    <th className="px-6 py-3 text-center text-xs font-semibold text-gray-700 uppercase tracking-wider">
                      Semestre
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {subjectTeachers.map((subject) => (
                    <tr key={subject.subject_id} className="hover:bg-gray-50 transition-colors">
                      <td className="px-6 py-4 whitespace-nowrap">
                        <span className="text-sm font-mono font-semibold text-[#005B9A]">
                          {subject.subject_code}
                        </span>
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-gray-900">
                          {subject.subject_name}
                        </div>
                        {subject.teacher_specialization && (
                          <div className="text-xs text-gray-500 mt-1">
                            {subject.teacher_specialization}
                          </div>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <UserCircle className="w-5 h-5 text-gray-400 flex-shrink-0" />
                          <div>
                            <div className="text-sm font-medium text-gray-900">
                              {subject.teacher_name}
                            </div>
                            {subject.office_location && (
                              <div className="text-xs text-gray-500">
                                Bureau: {subject.office_location}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4">
                        <div className="space-y-1">
                          <a
                            href={`mailto:${subject.teacher_email}`}
                            className="flex items-center gap-1 text-sm text-[#005B9A] hover:underline"
                          >
                            <Mail className="w-3 h-3" />
                            <span className="truncate max-w-[200px]">{subject.teacher_email}</span>
                          </a>
                          {subject.office_hours && (
                            <div className="text-xs text-gray-500">
                              🕒 {subject.office_hours}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-green-100 text-green-800">
                          {subject.credits || 0} ECTS
                        </span>
                      </td>
                      <td className="px-6 py-4 text-center">
                        <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                          S{subject.semester || '?'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default MyClass;
