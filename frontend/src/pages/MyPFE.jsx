import React, { useState, useEffect } from 'react';
import {
  FileText,
  User,
  Calendar,
  MapPin,
  Upload,
  CheckCircle,
  Clock,
  AlertCircle,
  Loader,
  Users,
  Award,
  Send,
  Download,
  Building2
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '../services/api';

const MyPFE = () => {
  const [pfeData, setPfeData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [showProposalForm, setShowProposalForm] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [proposalForm, setProposalForm] = useState({
    title: '',
    description: '',
    companyName: '',
    companySupervisor: ''
  });

  useEffect(() => {
    fetchPFEData();
  }, []);

  const fetchPFEData = async () => {
    setIsLoading(true);
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      if (!user || !user.id) {
        throw new Error('User not found');
      }

      const response = await api.get(`/api/students/${user.id}/pfe`);
      setPfeData(response.data);
    } catch (err) {
      console.error('Error fetching PFE data:', err);
      toast.error('Impossible de charger les informations PFE');
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmitProposal = async (e) => {
    e.preventDefault();
    
    if (!proposalForm.title || !proposalForm.description) {
      toast.error('Le titre et la description sont requis');
      return;
    }

    setIsSubmitting(true);
    try {
      const user = JSON.parse(localStorage.getItem('user'));
      await api.post(`/api/students/${user.id}/pfe/proposal`, proposalForm);
      
      toast.success('Proposition PFE soumise avec succès!');
      setShowProposalForm(false);
      setProposalForm({ title: '', description: '', companyName: '', companySupervisor: '' });
      fetchPFEData(); // Refresh data
    } catch (err) {
      console.error('Error submitting proposal:', err);
      toast.error(err.response?.data?.error || 'Erreur lors de la soumission');
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusInfo = (status) => {
    switch (status) {
      case 'proposed':
        return {
          label: 'Proposition soumise',
          color: 'yellow',
          icon: Clock,
          description: 'Votre proposition est en attente d\'approbation'
        };
      case 'approved':
        return {
          label: 'Approuvé',
          color: 'green',
          icon: CheckCircle,
          description: 'Votre PFE a été approuvé, vous pouvez commencer'
        };
      case 'rejected':
        return {
          label: 'Rejeté',
          color: 'red',
          icon: AlertCircle,
          description: 'Votre proposition a été rejetée, soumettez une nouvelle proposition'
        };
      case 'in_progress':
        return {
          label: 'En cours',
          color: 'blue',
          icon: FileText,
          description: 'Travail en cours de réalisation'
        };
      case 'defense_scheduled':
        return {
          label: 'Soutenance programmée',
          color: 'purple',
          icon: Calendar,
          description: 'Votre soutenance est programmée'
        };
      case 'completed':
        return {
          label: 'Terminé',
          color: 'green',
          icon: Award,
          description: 'PFE complété avec succès'
        };
      default:
        return {
          label: 'Statut inconnu',
          color: 'gray',
          icon: AlertCircle,
          description: ''
        };
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <Loader className="w-12 h-12 animate-spin text-[#005B9A] mx-auto mb-4" />
          <p className="text-gray-600">Chargement de votre PFE...</p>
        </div>
      </div>
    );
  }

  const hasPFE = pfeData?.hasPFE;
  const project = pfeData?.project;

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#005B9A] to-[#007ACC] rounded-xl shadow-lg p-8 text-white">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-3xl font-bold mb-2">Mon Projet de Fin d'Études (PFE)</h1>
              <p className="text-blue-100">
                {hasPFE ? 'Suivez l\'avancement de votre projet' : 'Soumettez votre proposition de PFE'}
              </p>
            </div>
            <FileText className="w-12 h-12 opacity-80" />
          </div>
        </div>

        {!hasPFE ? (
          /* No PFE - Show Submit Form */
          <div className="bg-white rounded-xl shadow-md p-8">
            <div className="text-center mb-8">
              <div className="bg-blue-100 w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-4">
                <FileText className="w-10 h-10 text-[#005B9A]" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900 mb-2">Aucun PFE pour le moment</h2>
              <p className="text-gray-600">
                Vous êtes en période PFE. Soumettez votre proposition de projet ci-dessous.
              </p>
            </div>

            {!showProposalForm ? (
              <div className="text-center">
                <button
                  onClick={() => setShowProposalForm(true)}
                  className="bg-[#005B9A] text-white px-8 py-3 rounded-lg font-semibold hover:bg-[#004875] transition-colors inline-flex items-center gap-2"
                >
                  <Send className="w-5 h-5" />
                  Soumettre une proposition
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitProposal} className="max-w-2xl mx-auto space-y-6">
                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Titre du projet *
                  </label>
                  <input
                    type="text"
                    value={proposalForm.title}
                    onChange={(e) => setProposalForm({ ...proposalForm, title: e.target.value })}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                    placeholder="Ex: Système de gestion universitaire avec microservices"
                    required
                  />
                </div>

                <div>
                  <label className="block text-sm font-semibold text-gray-700 mb-2">
                    Description détaillée *
                  </label>
                  <textarea
                    value={proposalForm.description}
                    onChange={(e) => setProposalForm({ ...proposalForm, description: e.target.value })}
                    rows={6}
                    className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                    placeholder="Décrivez votre projet en détail: objectifs, technologies utilisées, fonctionnalités..."
                    required
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Entreprise (optionnel)
                    </label>
                    <input
                      type="text"
                      value={proposalForm.companyName}
                      onChange={(e) => setProposalForm({ ...proposalForm, companyName: e.target.value })}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Nom de l'entreprise"
                    />
                  </div>

                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">
                      Encadrant entreprise (optionnel)
                    </label>
                    <input
                      type="text"
                      value={proposalForm.companySupervisor}
                      onChange={(e) => setProposalForm({ ...proposalForm, companySupervisor: e.target.value })}
                      className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                      placeholder="Nom de l'encadrant"
                    />
                  </div>
                </div>

                <div className="flex gap-4">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 bg-[#005B9A] text-white px-6 py-3 rounded-lg font-semibold hover:bg-[#004875] transition-colors disabled:opacity-50 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader className="w-5 h-5 animate-spin" />
                        Envoi en cours...
                      </>
                    ) : (
                      <>
                        <Send className="w-5 h-5" />
                        Soumettre
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowProposalForm(false)}
                    className="px-6 py-3 border-2 border-gray-300 text-gray-700 rounded-lg font-semibold hover:bg-gray-50 transition-colors"
                  >
                    Annuler
                  </button>
                </div>
              </form>
            )}
          </div>
        ) : (
          /* Has PFE - Show Project Details */
          <>
            {/* Status Card */}
            {project && (
              <div className={`bg-white rounded-xl shadow-md p-6 border-l-4 ${
                project.status === 'completed' ? 'border-green-500' :
                project.status === 'approved' ? 'border-blue-500' :
                project.status === 'defense_scheduled' ? 'border-purple-500' :
                project.status === 'proposed' ? 'border-yellow-500' :
                'border-gray-300'
              }`}>
                {(() => {
                  const statusInfo = getStatusInfo(project.status);
                  const StatusIcon = statusInfo.icon;
                  return (
                    <div className="flex items-center gap-4">
                      <div className={`bg-${statusInfo.color}-100 p-4 rounded-full`}>
                        <StatusIcon className={`w-8 h-8 text-${statusInfo.color}-600`} />
                      </div>
                      <div className="flex-1">
                        <h3 className="text-xl font-bold text-gray-900">{statusInfo.label}</h3>
                        <p className="text-gray-600 mt-1">{statusInfo.description}</p>
                      </div>
                      <div className={`px-4 py-2 rounded-full text-sm font-semibold bg-${statusInfo.color}-100 text-${statusInfo.color}-700`}>
                        {project.status.replace('_', ' ').toUpperCase()}
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}

            {/* Project Details */}
            {project && (
              <div className="bg-white rounded-xl shadow-md p-6">
                <h2 className="text-2xl font-bold text-gray-900 mb-6">{project.title}</h2>
                
                <div className="space-y-4 mb-6">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-2">Description</h3>
                    <p className="text-gray-700 leading-relaxed">{project.description}</p>
                  </div>

                  {project.companyName && (
                    <div className="flex items-center gap-3 p-4 bg-gray-50 rounded-lg">
                      <Building2 className="w-5 h-5 text-gray-600" />
                      <div>
                        <p className="text-sm text-gray-500">Entreprise</p>
                        <p className="font-semibold text-gray-900">{project.companyName}</p>
                        {project.companySupervisor && (
                          <p className="text-sm text-gray-600">Encadrant: {project.companySupervisor}</p>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-6 border-t">
                  {/* Supervisor */}
                  {project.supervisorName && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                        Encadrant Académique
                      </h3>
                      <div className="flex items-center gap-3">
                        <div className="bg-blue-100 p-3 rounded-full">
                          <User className="w-5 h-5 text-blue-600" />
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900">{project.supervisorName}</p>
                          <p className="text-sm text-gray-600">{project.supervisorEmail}</p>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Defense Info */}
                  {project.defenseDate && (
                    <div>
                      <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wide mb-3">
                        Soutenance
                      </h3>
                      <div className="space-y-2">
                        <div className="flex items-center gap-2 text-gray-700">
                          <Calendar className="w-5 h-5 text-gray-500" />
                          <span>{new Date(project.defenseDate).toLocaleDateString('fr-FR', {
                            weekday: 'long',
                            day: 'numeric',
                            month: 'long',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit'
                          })}</span>
                        </div>
                        {project.defenseRoom && (
                          <div className="flex items-center gap-2 text-gray-700">
                            <MapPin className="w-5 h-5 text-gray-500" />
                            <span>{project.defenseRoom}</span>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Jury Members */}
            {project?.jury && project.jury.length > 0 && (
              <div className="bg-white rounded-xl shadow-md p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <Users className="w-6 h-6 text-[#005B9A]" />
                  Jury de Soutenance
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {project.jury.map((member, index) => (
                    <div key={index} className="border border-gray-200 rounded-lg p-4">
                      <div className={`inline-block px-3 py-1 rounded-full text-xs font-semibold mb-3 ${
                        member.role === 'president' ? 'bg-purple-100 text-purple-700' :
                        member.role === 'supervisor' ? 'bg-blue-100 text-blue-700' :
                        'bg-green-100 text-green-700'
                      }`}>
                        {member.role === 'president' ? 'Président' :
                         member.role === 'supervisor' ? 'Encadrant' :
                         'Examinateur'}
                      </div>
                      <p className="font-semibold text-gray-900">{member.teacherName}</p>
                      <p className="text-sm text-gray-600">{member.teacherEmail}</p>
                      {member.grade && (
                        <div className="mt-3 pt-3 border-t">
                          <p className="text-2xl font-bold text-[#005B9A]">{member.grade}/20</p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Grades */}
            {project && (project.supervisorGrade || project.defenseGrade || project.finalGrade) && (
              <div className="bg-white rounded-xl shadow-md p-6">
                <h3 className="text-xl font-bold text-gray-900 mb-4 flex items-center gap-2">
                  <Award className="w-6 h-6 text-[#005B9A]" />
                  Notes
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {project.supervisorGrade && (
                    <div className="text-center p-6 bg-blue-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-2">Note Encadrant</p>
                      <p className="text-4xl font-bold text-blue-600">{project.supervisorGrade}</p>
                      <p className="text-xs text-gray-500 mt-1">40% de la note finale</p>
                    </div>
                  )}
                  {project.defenseGrade && (
                    <div className="text-center p-6 bg-purple-50 rounded-lg">
                      <p className="text-sm text-gray-600 mb-2">Note Soutenance</p>
                      <p className="text-4xl font-bold text-purple-600">{project.defenseGrade}</p>
                      <p className="text-xs text-gray-500 mt-1">60% de la note finale</p>
                    </div>
                  )}
                  {project.finalGrade && (
                    <div className="text-center p-6 bg-green-50 rounded-lg border-2 border-green-300">
                      <p className="text-sm text-gray-600 mb-2">Note Finale</p>
                      <p className="text-5xl font-bold text-green-600">{project.finalGrade}</p>
                      <p className="text-xs text-gray-500 mt-1">/ 20</p>
                    </div>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default MyPFE;
