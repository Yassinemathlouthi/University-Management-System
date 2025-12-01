import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../context/AuthProvider';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Send, User, AlertCircle, RefreshCw } from 'lucide-react';
import { messagingService } from '../services/messagingService';
import toast from 'react-hot-toast';

const MessagingThread = () => {
  const { user } = useAuth();
  const { threadId } = useParams();
  const navigate = useNavigate();
  const messagesEndRef = useRef(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [thread, setThread] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (threadId) {
      fetchThread();
      fetchMessages();
      // Poll for new messages every 5 seconds
      const interval = setInterval(fetchMessages, 5000);
      return () => clearInterval(interval);
    }
  }, [threadId]);

  useEffect(() => {
    // Auto-scroll to bottom when new messages arrive
    scrollToBottom();
  }, [messages]);

  const fetchThread = async () => {
    try {
      // Get thread info from threads list
      const { data, error: err } = await messagingService.getThreads();
      if (data) {
        const foundThread = data.find(t => t.id === threadId);
        if (foundThread) {
          // Fetch participants separately
          const { data: participantsData } = await messagingService.getThreadParticipants(threadId);
          setThread({
            ...foundThread,
            participants: participantsData || []
          });
        } else {
          setThread(null);
        }
      } else if (err) {
        console.warn('Error fetching thread:', err);
      }
    } catch (err) {
      console.warn('Error fetching thread:', err);
    }
  };

  const fetchMessages = async () => {
    try {
      const { data, error: err } = await messagingService.getThreadMessages(threadId);
      if (data) {
        setMessages(data || []);
        setError(null);
        // Mark unread messages as read
        data.forEach(msg => {
          if (!msg.is_read && msg.sender_id !== user.id) {
            messagingService.markMessageAsRead(msg.id).catch(console.warn);
          }
        });
      } else if (err) {
        setError('Erreur lors du chargement des messages');
        console.error('Error fetching messages:', err);
        // Keep existing messages if available
      }
    } catch (err) {
      setError('Erreur lors du chargement des messages');
      console.error('Error fetching messages:', err);
      // Keep existing messages if available
    } finally {
      setLoading(false);
    }
  };

  const handleSendMessage = async () => {
    if (!newMessage.trim()) {
      return;
    }

    setSending(true);
    const { data, error } = await messagingService.sendMessage(threadId, newMessage);
    
    if (error) {
      toast.error('Erreur lors de l\'envoi du message');
    } else {
      setNewMessage('');
      // Add message optimistically
      setMessages(prev => [...prev, data]);
      scrollToBottom();
    }
    setSending(false);
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const getTimeDisplay = (timestamp) => {
    const date = new Date(timestamp);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const messageDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    
    const isToday = messageDate.getTime() === today.getTime();
    const isYesterday = messageDate.getTime() === today.getTime() - 86400000;

    if (isToday) {
      return date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } else if (isYesterday) {
      return 'Hier ' + date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    } else {
      return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) + ' ' +
             date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
    }
  };

  const groupMessagesByDate = () => {
    const groups = {};
    messages.forEach(msg => {
      const date = new Date(msg.created_at).toLocaleDateString('fr-FR', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric'
      });
      if (!groups[date]) {
        groups[date] = [];
      }
      groups[date].push(msg);
    });
    return groups;
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
      </div>
    );
  }

  if (!thread) {
    return (
      <div className="bg-white rounded-2xl p-12 text-center shadow-lg">
        <p className="text-gray-600 mb-4">Conversation introuvable</p>
        <button
          onClick={() => navigate('/messaging')}
          className="px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors font-semibold"
        >
          Retour à la messagerie
        </button>
      </div>
    );
  }

  const participants = thread.participants || [];
  const otherParticipants = participants.filter(p => p.user_id !== user.id);
  const messageGroups = groupMessagesByDate();

  return (
    <div className="flex flex-col h-[calc(100vh-200px)]">
      {/* Error Banner */}
      {error && (
        <div className="mb-4 bg-yellow-50 border-l-4 border-yellow-400 p-4 rounded-lg">
          <div className="flex items-center justify-between">
            <div className="flex items-center">
              <AlertCircle className="w-5 h-5 text-yellow-600 mr-2" />
              <p className="text-yellow-800">{error}</p>
            </div>
            <button
              onClick={fetchMessages}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Header */}
      <div className="bg-white rounded-t-xl p-6 shadow-md border-b border-gray-200">
        <div className="flex items-center gap-4">
          <button
            onClick={() => navigate('/messaging')}
            className="p-2 text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <ArrowLeft size={24} />
          </button>
          
          <div className="flex-1">
            <h2 className="text-xl font-bold text-gray-800">{thread.subject}</h2>
            <p className="text-sm text-gray-600">
              {otherParticipants.length > 0
                ? otherParticipants.map(p => `${p.name || p.email} (${p.email})`).join(', ')
                : 'Aucun participant'}
            </p>
          </div>
        </div>
      </div>

      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto bg-gray-50 p-6">
        {messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center text-gray-500">
              <p>Aucun message dans cette conversation</p>
              <p className="text-sm mt-2">Commencez la discussion ci-dessous</p>
            </div>
          </div>
        ) : (
          <div className="space-y-6">
            {Object.entries(messageGroups).map(([date, msgs]) => (
              <div key={date}>
                {/* Date Separator */}
                <div className="flex items-center gap-4 mb-4">
                  <div className="flex-1 h-px bg-gray-300"></div>
                  <span className="text-xs font-semibold text-gray-500 uppercase">{date}</span>
                  <div className="flex-1 h-px bg-gray-300"></div>
                </div>

                {/* Messages for this date */}
                <div className="space-y-3">
                  {msgs.map((message, index) => {
                    const isOwnMessage = message.sender_id === user.id;
                    const sender = participants.find(p => p.user_id === message.sender_id);
                    const showAvatar = !isOwnMessage && (index === 0 || msgs[index - 1].sender_id !== message.sender_id);

                    return (
                      <div
                        key={message.id}
                        className={`flex items-end gap-2 ${isOwnMessage ? 'justify-end' : 'justify-start'}`}
                      >
                        {!isOwnMessage && (
                          <div className="flex-shrink-0 w-8 h-8">
                            {showAvatar && (
                              <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#005B9A] to-[#00B8D4] flex items-center justify-center text-white font-semibold text-sm">
                                {sender?.name?.[0]?.toUpperCase() || 'U'}
                              </div>
                            )}
                          </div>
                        )}

                        <div className={`max-w-[70%] ${isOwnMessage ? 'items-end' : 'items-start'}`}>
                          {!isOwnMessage && showAvatar && (
                            <p className="text-xs font-semibold text-gray-600 mb-1 px-1">{sender?.name || 'Utilisateur'}</p>
                          )}
                          <div
                            className={`rounded-2xl px-4 py-3 ${
                              isOwnMessage
                                ? 'bg-gradient-to-br from-[#005B9A] to-[#00B8D4] text-white rounded-br-sm'
                                : 'bg-white text-gray-800 shadow-md rounded-bl-sm'
                            }`}
                          >
                            <p className="whitespace-pre-wrap break-words">{message.content || message.body}</p>
                          </div>
                          <p className={`text-xs text-gray-500 mt-1 px-1 ${isOwnMessage ? 'text-right' : 'text-left'}`}>
                            {getTimeDisplay(message.created_at)}
                          </p>
                        </div>

                        {isOwnMessage && <div className="flex-shrink-0 w-8"></div>}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Message Input */}
      <div className="bg-white rounded-b-xl p-6 shadow-md border-t border-gray-200">
        <div className="flex items-end gap-4">
          <textarea
            value={newMessage}
            onChange={(e) => setNewMessage(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Écrivez votre message... (Entrée pour envoyer, Maj+Entrée pour nouvelle ligne)"
            rows="1"
            className="flex-1 px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-[#005B9A] focus:border-transparent resize-none"
            style={{ minHeight: '50px', maxHeight: '150px' }}
          />
          <button
            onClick={handleSendMessage}
            disabled={sending || !newMessage.trim()}
            className="px-6 py-3 bg-[#005B9A] text-white rounded-lg hover:bg-[#004080] transition-colors font-semibold disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            <Send size={20} />
            Envoyer
          </button>
        </div>
        <p className="text-xs text-gray-500 mt-2">
          Appuyez sur <kbd className="px-1 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs">Entrée</kbd> pour envoyer,{' '}
          <kbd className="px-1 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs">Maj</kbd> +{' '}
          <kbd className="px-1 py-0.5 bg-gray-100 border border-gray-300 rounded text-xs">Entrée</kbd> pour une nouvelle ligne
        </p>
      </div>
    </div>
  );
};

export default MessagingThread;

