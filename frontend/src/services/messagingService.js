// Messaging Service
import api from './api';

export const messagingService = {
  // Get user's threads
  getThreads: async () => {
    try {
      const response = await api.get('/api/messaging/threads');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Create new thread (participantEmails is array of email addresses)
  createThread: async (subject, participantEmails) => {
    try {
      const response = await api.post('/api/messaging/threads', { subject, participantEmails });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get thread messages
  getThreadMessages: async (threadId) => {
    try {
      const response = await api.get(`/api/messaging/threads/${threadId}/messages`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Send message
  sendMessage: async (threadId, content) => {
    try {
      const response = await api.post(`/api/messaging/threads/${threadId}/messages`, { content });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Mark message as read
  markMessageAsRead: async (messageId) => {
    try {
      const response = await api.patch(`/api/messaging/messages/${messageId}/read`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Mark thread as read
  markThreadAsRead: async (threadId) => {
    try {
      const response = await api.patch(`/api/messaging/threads/${threadId}/read`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get thread participants
  getThreadParticipants: async (threadId) => {
    try {
      const response = await api.get(`/api/messaging/threads/${threadId}/participants`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  }
};

