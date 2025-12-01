import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { useNavigate } from 'react-router-dom';
import { MessageSquare, PlusCircle, Search, Circle, User, Users, AlertCircle, RefreshCw } from 'lucide-react';
import { messagingService } from '../services/messagingService';
import toast from 'react-hot-toast';

const MessagingInbox = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [threads, setThreads] = useState([]);
  const [showNewMessageModal, setShowNewMessageModal] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [newThread, setNewThread] = useState({ subject: '', recipientEmail: '', message: '' });

  useEffect(() => {
    fetchThreads();
  }, []);

  const fetchThreads = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await messagingService.getThreads();
      if (data) {
        // Fetch participants for each thread
        const threadsWithParticipants = await Promise.all(
          data.map(async (thread) => {
            const { data: participants } = await messagingService.getThreadParticipants(thread.id);
            return {
              ...thread,
              participants: participants || []
            };
          })
        );
        setThreads(threadsWithParticipants);
        setError(null);
      } else if (err) {
        setError('Erreur lors du chargement des messages');
        console.error('Error fetching threads:', err);
        // Keep existing threads if available
      }
    } catch (err) {
      setError('Erreur lors du chargement des messages');
      console.error('Error fetching threads:', err);
      // Keep existing threads if available
    } finally {
      setLoading(false);
    }
  };

  const handleCreateThread = async () => {
    if (!newThread.subject.trim() || !newThread.recipientEmail.trim() || !newThread.message.trim()) {
      toast.error('Tous les champs sont requis');
      return;
    }

    const { data, error } = await messagingService.createThread(newThread.subject, [newThread.recipientEmail]);
    
    if (error) {
      toast.error('Erreur lors de la création du fil de discussion');
      console.error('Create thread error:', error);
      return;
    }

    // Send first message
    const { error: messageError } = await messagingService.sendMessage(data.id, newThread.message);
    
    if (messageError) {
      toast.error('Fil créé mais erreur d\'envoi du message');
      console.error('Send message error:', messageError);
    } else {
      toast.success('Message envoyé avec succès!');
      setShowNewMessageModal(false);
      setNewThread({ subject: '', recipientEmail: '', message: '' });
      fetchThreads();
    }
  };

  const filteredThreads = threads.filter(thread =>
    thread.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
    thread.participants?.some(p => p.name?.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const getTimeAgo = (timestamp) => {
    const now = new Date();
    const then = new Date(timestamp);
    const seconds = Math.floor((now - then) / 1000);

    if (seconds < 60) return 'À l\'instant';
    if (seconds < 3600) return `Il y a ${Math.floor(seconds / 60)} min`;
    if (seconds < 86400) return `Il y a ${Math.floor(seconds / 3600)}h`;
    if (seconds < 604800) return `Il y a ${Math.floor(seconds / 86400)}j`;
    return then.toLocaleDateString('fr-FR');
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  return (
    <div>
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Messagerie</h1>
          <p className="text-gray-600">Communiquez avec vos enseignants et l'administration</p>
        </div>
        <button
          onClick={() => setShowNewMessageModal(true)}
          className="flex items-center gap-2 px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors font-semibold shadow-lg"
        >
          <PlusCircle size={20} />
          Nouveau message
        </button>
      </div>

      {/* Error Banner */}
      {error && (
        <div className="bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchThreads}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder="Rechercher une conversation..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
          />
        </div>
      </div>

      {/* Threads List */}
      {filteredThreads.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-lg">
          <MessageSquare className="mx-auto mb-4 opacity-50" size={64} />
          <h3 className="text-xl font-semibold text-gray-800 mb-2">
            {searchTerm ? 'Aucun résultat' : 'Aucune conversation'}
          </h3>
          <p className="text-gray-600 mb-6">
            {searchTerm
              ? 'Essayez avec un autre terme de recherche'
              : 'Commencez une nouvelle conversation pour échanger'}
          </p>
          {!searchTerm && (
            <button
              onClick={() => setShowNewMessageModal(true)}
              className="inline-flex items-center gap-2 px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors font-semibold"
            >
              <PlusCircle size={20} />
              Nouveau message
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredThreads.map((thread) => {
            const unreadCount = thread.unread_count || 0;
            const hasUnread = unreadCount > 0;
            const participants = thread.participants || [];
            const otherParticipants = participants.filter(p => p.user_id !== user.id);

            return (
              <div
                key={thread.id}
                onClick={() => navigate(`/messaging/${thread.id}`)}
                className={`bg-white rounded-xl p-5 shadow-md hover:shadow-lg transition-all cursor-pointer border ${
                  hasUnread ? 'border-l-4 border-l-blue-500 bg-blue-50' : 'border-gray-200'
                }`}
              >
                <div className="flex items-start gap-4">
                  {/* Avatar */}
                  <div className="flex-shrink-0">
                    {otherParticipants.length === 1 ? (
                      <div className="w-12 h-12 rounded-full bg-gradient-to-br from-[#005B9A] to-[#00B8D4] flex items-center justify-center text-white font-bold text-lg">
                        {otherParticipants[0]?.name?.[0]?.toUpperCase() || 'U'}
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
                        <Users className="text-gray-600" size={24} />
                      </div>
                    )}
                  </div>

                  {/* Content */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div className="flex-1 min-w-0">
                        <h3 className={`text-lg font-semibold text-gray-800 truncate ${hasUnread ? 'font-bold' : ''}`}>
                          {thread.subject}
                        </h3>
                        <p className="text-sm text-gray-600 truncate">
                          {otherParticipants.length > 0
                            ? otherParticipants.map(p => `${p.name || p.email} (${p.email})`).join(', ')
                            : 'Aucun participant'}
                        </p>
                      </div>
                      <div className="flex-shrink-0 text-right">
                        <p className="text-sm text-gray-500 mb-1">
                          {getTimeAgo(thread.last_message_at || thread.created_at)}
                        </p>
                        {hasUnread && (
                          <span className="inline-flex items-center justify-center px-3 py-1 text-xs font-bold text-white bg-blue-500 rounded-full">
                            {unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                    {thread.last_message && (
                      <p className={`text-sm text-gray-600 line-clamp-2 ${hasUnread ? 'font-semibold' : ''}`}>
                        {thread.last_message}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Message Modal */}
      {showNewMessageModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-2xl">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Nouveau message</h2>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Destinataire (Email) <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={newThread.recipientEmail}
                  onChange={(e) => setNewThread({ ...newThread, recipientEmail: e.target.value })}
                  placeholder="enseignant@iset.tn"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Sujet <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={newThread.subject}
                  onChange={(e) => setNewThread({ ...newThread, subject: e.target.value })}
                  placeholder="Sujet de votre message"
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Message <span className="text-red-500">*</span>
                </label>
                <textarea
                  value={newThread.message}
                  onChange={(e) => setNewThread({ ...newThread, message: e.target.value })}
                  rows="6"
                  placeholder="Votre message..."
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => {
                  setShowNewMessageModal(false);
                  setNewThread({ subject: '', recipientEmail: '', message: '' });
                }}
                className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
              >
                Annuler
              </button>
              <button
                onClick={handleCreateThread}
                className="flex-1 px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors font-semibold"
              >
                Envoyer
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default MessagingInbox;

