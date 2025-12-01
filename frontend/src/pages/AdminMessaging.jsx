import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { 
  MessageSquare, PlusCircle, Search, Users, User, 
  Briefcase, GraduationCap, AlertCircle, RefreshCw 
} from 'lucide-react';
import toast from 'react-hot-toast';

const AdminMessaging = () => {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [activeTab, setActiveTab] = useState('student'); // student, teacher, staff
  const [threads, setThreads] = useState([]);
  const [users, setUsers] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [showNewMessageModal, setShowNewMessageModal] = useState(false);
  const [newThread, setNewThread] = useState({ 
    subject: '', 
    recipientEmails: [], 
    message: '',
    conversationType: 'admin_student' 
  });

  const API_BASE_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';

  const tabs = [
    { id: 'student', label: 'Étudiants', icon: GraduationCap, conversationType: 'admin_student' },
    { id: 'teacher', label: 'Enseignants', icon: User, conversationType: 'admin_teacher' },
    { id: 'staff', label: 'Personnel', icon: Briefcase, conversationType: 'admin_staff' }
  ];

  useEffect(() => {
    fetchThreads();
    fetchUsers();
  }, [activeTab]);

  const fetchThreads = async () => {
    setLoading(true);
    setError(null);
    try {
      const currentTab = tabs.find(t => t.id === activeTab);
      const response = await fetch(
        `${API_BASE_URL}/api/messaging/conversations/by-role?role=${currentTab.conversationType}&page=1&limit=50`,
        { credentials: 'include' }
      );

      if (!response.ok) throw new Error('Failed to fetch threads');

      const data = await response.json();
      setThreads(data.threads || []);
      setError(null);
    } catch (err) {
      setError('Erreur lors du chargement des conversations');
      console.error('Error fetching threads:', err);
    } finally {
      setLoading(false);
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/messaging/users/by-role?role=${activeTab}&limit=100`,
        { credentials: 'include' }
      );

      if (!response.ok) throw new Error('Failed to fetch users');

      const data = await response.json();
      setUsers(data.users || []);
    } catch (err) {
      console.error('Error fetching users:', err);
    }
  };

  const handleCreateThread = async () => {
    if (!newThread.subject.trim() || newThread.recipientEmails.length === 0 || !newThread.message.trim()) {
      toast.error('Tous les champs sont requis');
      return;
    }

    try {
      // Create thread with conversation type
      const createResponse = await fetch(`${API_BASE_URL}/api/messaging/threads/with-role`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          subject: newThread.subject,
          participantEmails: newThread.recipientEmails,
          conversationType: newThread.conversationType
        })
      });

      if (!createResponse.ok) throw new Error('Failed to create thread');

      const createData = await createResponse.json();

      // Send first message
      const messageResponse = await fetch(`${API_BASE_URL}/api/messaging/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          threadId: createData.threadId,
          content: newThread.message
        })
      });

      if (!messageResponse.ok) throw new Error('Failed to send message');

      toast.success('Message envoyé avec succès!');
      setShowNewMessageModal(false);
      setNewThread({ 
        subject: '', 
        recipientEmails: [], 
        message: '',
        conversationType: tabs.find(t => t.id === activeTab).conversationType
      });
      fetchThreads();
    } catch (err) {
      toast.error('Erreur lors de l\'envoi du message');
      console.error('Send message error:', err);
    }
  };

  const handleTabChange = (tabId) => {
    setActiveTab(tabId);
    setSearchTerm('');
  };

  const filteredThreads = threads.filter(thread =>
    thread.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
    thread.participants?.some(p => p.name?.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  const filteredUsers = users.filter(user =>
    user.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (user.enrollment_no && user.enrollment_no.toLowerCase().includes(searchTerm.toLowerCase())) ||
    (user.specialization && user.specialization.toLowerCase().includes(searchTerm.toLowerCase()))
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

  return (
    <div className="container mx-auto px-4 py-8">
      {/* Header */}
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-gray-800 mb-2">Messagerie Administrative</h1>
          <p className="text-gray-600">Communiquez avec les étudiants, enseignants et le personnel</p>
        </div>
        <button
          onClick={() => {
            const currentTab = tabs.find(t => t.id === activeTab);
            setNewThread({ 
              ...newThread, 
              conversationType: currentTab.conversationType,
              recipientEmails: []
            });
            setShowNewMessageModal(true);
          }}
          className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold shadow-lg"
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
              onClick={() => {
                fetchThreads();
                fetchUsers();
              }}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="mb-6">
        <div className="border-b border-gray-200">
          <nav className="-mb-px flex space-x-8">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => handleTabChange(tab.id)}
                  className={`
                    flex items-center gap-2 py-4 px-1 border-b-2 font-medium text-sm transition-colors
                    ${isActive
                      ? 'border-blue-500 text-blue-600'
                      : 'border-transparent text-gray-500 hover:text-gray-700 hover:border-gray-300'
                    }
                  `}
                >
                  <Icon className="w-5 h-5" />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Search Bar */}
      <div className="mb-6">
        <div className="relative">
          <Search className="absolute left-4 top-1/2 transform -translate-y-1/2 text-gray-400" size={20} />
          <input
            type="text"
            placeholder={`Rechercher dans ${tabs.find(t => t.id === activeTab)?.label}...`}
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-12 pr-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Threads List */}
          <div className="lg:col-span-2">
            <div className="bg-white rounded-lg shadow">
              <div className="p-4 border-b">
                <h2 className="text-lg font-semibold text-gray-800">
                  Conversations ({filteredThreads.length})
                </h2>
              </div>
              
              {filteredThreads.length === 0 ? (
                <div className="p-12 text-center">
                  <MessageSquare className="mx-auto mb-4 opacity-50 text-gray-400" size={64} />
                  <h3 className="text-xl font-semibold text-gray-800 mb-2">
                    {searchTerm ? 'Aucun résultat' : 'Aucune conversation'}
                  </h3>
                  <p className="text-gray-600 mb-6">
                    {searchTerm
                      ? 'Essayez avec un autre terme de recherche'
                      : 'Commencez une nouvelle conversation'}
                  </p>
                  {!searchTerm && (
                    <button
                      onClick={() => setShowNewMessageModal(true)}
                      className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold"
                    >
                      <PlusCircle size={20} />
                      Nouveau message
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-gray-200">
                  {filteredThreads.map((thread) => {
                    const unreadCount = thread.unread_count || 0;
                    const hasUnread = unreadCount > 0;
                    const participants = thread.participants || [];

                    return (
                      <div
                        key={thread.id}
                        onClick={() => navigate(`/messaging/${thread.id}`)}
                        className={`p-4 hover:bg-gray-50 cursor-pointer transition-colors ${
                          hasUnread ? 'bg-blue-50' : ''
                        }`}
                      >
                        <div className="flex items-start gap-4">
                          {/* Avatar */}
                          <div className="flex-shrink-0">
                            {participants.length === 1 ? (
                              <div className="w-12 h-12 rounded-full bg-gradient-to-br from-blue-500 to-cyan-500 flex items-center justify-center text-white font-bold text-lg">
                                {participants[0]?.name?.[0]?.toUpperCase() || 'U'}
                              </div>
                            ) : (
                              <div className="w-12 h-12 rounded-full bg-gray-200 flex items-center justify-center">
                                <Users className="text-gray-600" size={24} />
                              </div>
                            )}
                          </div>

                          {/* Content */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-4 mb-1">
                              <div className="flex-1 min-w-0">
                                <h3 className={`text-base font-semibold text-gray-800 truncate ${hasUnread ? 'font-bold' : ''}`}>
                                  {thread.subject}
                                </h3>
                                <p className="text-sm text-gray-600 truncate">
                                  {participants.length > 0
                                    ? participants.map(p => p.name).join(', ')
                                    : 'Aucun participant'}
                                </p>
                              </div>
                              <div className="flex-shrink-0 text-right">
                                <p className="text-xs text-gray-500 mb-1">
                                  {getTimeAgo(thread.last_message_at || thread.created_at)}
                                </p>
                                {hasUnread && (
                                  <span className="inline-flex items-center justify-center px-2 py-0.5 text-xs font-bold text-white bg-blue-500 rounded-full">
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
            </div>
          </div>

          {/* Users List */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg shadow">
              <div className="p-4 border-b">
                <h2 className="text-lg font-semibold text-gray-800">
                  {tabs.find(t => t.id === activeTab)?.label} ({filteredUsers.length})
                </h2>
              </div>
              
              <div className="divide-y divide-gray-200 max-h-[600px] overflow-y-auto">
                {filteredUsers.length === 0 ? (
                  <div className="p-8 text-center">
                    <Users className="mx-auto mb-2 opacity-50 text-gray-400" size={48} />
                    <p className="text-gray-600">
                      {searchTerm ? 'Aucun résultat' : 'Aucun utilisateur'}
                    </p>
                  </div>
                ) : (
                  filteredUsers.map((user) => (
                    <div
                      key={user.user_id}
                      className="p-3 hover:bg-gray-50 cursor-pointer"
                      onClick={() => {
                        setNewThread({
                          ...newThread,
                          recipientEmails: [user.email],
                          conversationType: tabs.find(t => t.id === activeTab).conversationType
                        });
                        setShowNewMessageModal(true);
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-gradient-to-br from-gray-400 to-gray-600 flex items-center justify-center text-white font-bold">
                          {user.full_name?.[0]?.toUpperCase() || 'U'}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">
                            {user.full_name}
                          </p>
                          <p className="text-xs text-gray-600 truncate">
                            {user.email}
                          </p>
                          {user.enrollment_no && (
                            <p className="text-xs text-gray-500">
                              {user.enrollment_no}
                            </p>
                          )}
                          {user.specialization && (
                            <p className="text-xs text-gray-500">
                              {user.specialization}
                            </p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* New Message Modal */}
      {showNewMessageModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl p-8 max-w-2xl w-full shadow-2xl max-h-screen overflow-y-auto">
            <h2 className="text-2xl font-bold text-gray-800 mb-6">Nouveau message</h2>

            <div className="space-y-4 mb-6">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Type de Conversation
                </label>
                <select
                  value={newThread.conversationType}
                  onChange={(e) => setNewThread({ ...newThread, conversationType: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                >
                  <option value="admin_student">Admin → Étudiant</option>
                  <option value="admin_teacher">Admin → Enseignant</option>
                  <option value="admin_staff">Admin → Personnel</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">
                  Destinataires (Emails) <span className="text-red-500">*</span>
                </label>
                <select
                  multiple
                  value={newThread.recipientEmails}
                  onChange={(e) => {
                    const selected = Array.from(e.target.selectedOptions, option => option.value);
                    setNewThread({ ...newThread, recipientEmails: selected });
                  }}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  size="5"
                >
                  {filteredUsers.map(user => (
                    <option key={user.user_id} value={user.email}>
                      {user.full_name} ({user.email})
                    </option>
                  ))}
                </select>
                <p className="mt-1 text-xs text-gray-500">
                  Maintenez Ctrl (Windows) ou Cmd (Mac) pour sélectionner plusieurs destinataires
                </p>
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
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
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
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => {
                  setShowNewMessageModal(false);
                  setNewThread({ 
                    subject: '', 
                    recipientEmails: [], 
                    message: '',
                    conversationType: tabs.find(t => t.id === activeTab).conversationType
                  });
                }}
                className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors font-semibold"
              >
                Annuler
              </button>
              <button
                onClick={handleCreateThread}
                className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors font-semibold"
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

export default AdminMessaging;
