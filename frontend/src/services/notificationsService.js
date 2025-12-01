// Notifications Service
import api from './api';

export const notificationsService = {
  // Get user notifications
  getNotifications: async (page = 1, limit = 20, unreadOnly = false) => {
    try {
      const response = await api.get('/api/notifications', {
        params: { page, limit, unreadOnly }
      });
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Create notification (internal use)
  createNotification: async (notificationData) => {
    try {
      const response = await api.post('/api/notifications', notificationData);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Mark notification as read
  markAsRead: async (notificationId) => {
    try {
      const response = await api.patch(`/api/notifications/${notificationId}/read`);
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Mark all as read
  markAllAsRead: async () => {
    try {
      const response = await api.patch('/api/notifications/all/read');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Get unread count
  getUnreadCount: async () => {
    try {
      const response = await api.get('/api/notifications/unread-count');
      return { data: response.data, error: null };
    } catch (error) {
      return { data: null, error };
    }
  },

  // Connect to SSE stream
  connectToStream: (onMessage, onError) => {
    const token = localStorage.getItem('auth_token');
    const eventSource = new EventSource(`${import.meta.env.VITE_API_URL || 'http://localhost:5000'}/api/notifications/stream?token=${token}`);

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        onMessage(data);
      } catch (error) {
        console.error('Error parsing SSE data:', error);
      }
    };

    eventSource.onerror = (error) => {
      console.error('SSE connection error:', error);
      if (onError) onError(error);
    };

    return eventSource;
  }
};

