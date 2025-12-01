import React, { useState, useEffect } from 'react';
import { Bell } from 'lucide-react';
import { Link } from 'react-router-dom';
import { notificationsService } from '../services/notificationsService';
import toast from 'react-hot-toast';

const NotificationsBell = () => {
  const [unreadCount, setUnreadCount] = useState(0);
  const [notifications, setNotifications] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetchUnreadCount();
    fetchRecentNotifications();
    
    // Connect to SSE stream for real-time updates
    const eventSource = notificationsService.connectToStream(
      (notification) => {
        // Add new notification to list
        setNotifications(prev => [notification, ...prev].slice(0, 5));
        setUnreadCount(prev => prev + 1);
        // Show toast
        toast.info(notification.title, {
          icon: getNotificationIcon(notification.type),
        });
      },
      (error) => {
        console.error('SSE connection error:', error);
        // Fallback to polling every 30 seconds
        startPolling();
      }
    );

    return () => {
      if (eventSource) {
        eventSource.close();
      }
    };
  }, []);

  const fetchUnreadCount = async () => {
    const { data } = await notificationsService.getUnreadCount();
    if (data) {
      setUnreadCount(data.count);
    }
  };

  const fetchRecentNotifications = async () => {
    setLoading(true);
    const { data } = await notificationsService.getNotifications(1, 5, false);
    if (data) {
      setNotifications(data.notifications || []);
    }
    setLoading(false);
  };

  const startPolling = () => {
    const interval = setInterval(() => {
      fetchUnreadCount();
      fetchRecentNotifications();
    }, 30000); // Poll every 30 seconds

    return () => clearInterval(interval);
  };

  const handleMarkAsRead = async (notificationId, e) => {
    e.preventDefault();
    e.stopPropagation();
    
    const { error } = await notificationsService.markAsRead(notificationId);
    if (!error) {
      setNotifications(prev =>
        prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n)
      );
      setUnreadCount(prev => Math.max(0, prev - 1));
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'absence':
        return '✋';
      case 'schedule_change':
        return '📅';
      case 'grade_posted':
        return '📊';
      case 'elimination_warning':
        return '⚠️';
      default:
        return '📢';
    }
  };

  const getTimeAgo = (timestamp) => {
    const now = new Date();
    const then = new Date(timestamp);
    const seconds = Math.floor((now - then) / 1000);

    if (seconds < 60) return 'À l\'instant';
    if (seconds < 3600) return `Il y a ${Math.floor(seconds / 60)} min`;
    if (seconds < 86400) return `Il y a ${Math.floor(seconds / 3600)}h`;
    return `Il y a ${Math.floor(seconds / 86400)}j`;
  };

  return (
    <div className="relative">
      <button
        onClick={() => setShowDropdown(!showDropdown)}
        className="relative p-2 text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-lg transition-colors"
      >
        <Bell size={24} />
        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 inline-flex items-center justify-center px-2 py-1 text-xs font-bold leading-none text-white transform translate-x-1/2 -translate-y-1/2 bg-red-500 rounded-full">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {showDropdown && (
        <>
          <div
            className="fixed inset-0 z-10"
            onClick={() => setShowDropdown(false)}
          />
          <div className="absolute right-0 z-20 mt-2 w-96 bg-white rounded-lg shadow-2xl border border-gray-200 max-h-[500px] overflow-hidden">
            {/* Header */}
            <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between bg-gradient-to-r from-[#005B9A] to-[#00B8D4]">
              <h3 className="text-lg font-semibold text-white">Notifications</h3>
              {unreadCount > 0 && (
                <span className="px-2 py-1 text-xs font-semibold text-white bg-white/20 rounded-full">
                  {unreadCount} non lues
                </span>
              )}
            </div>

            {/* Notifications List */}
            <div className="overflow-y-auto max-h-[400px]">
              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-[#005B9A]"></div>
                </div>
              ) : notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-gray-500">
                  <Bell className="mx-auto mb-2 opacity-50" size={48} />
                  <p>Aucune notification</p>
                </div>
              ) : (
                notifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`px-4 py-3 border-b border-gray-100 hover:bg-gray-50 transition-colors cursor-pointer ${
                      !notification.is_read ? 'bg-blue-50' : ''
                    }`}
                    onClick={() => {
                      if (!notification.is_read) {
                        handleMarkAsRead(notification.id, { preventDefault: () => {}, stopPropagation: () => {} });
                      }
                      setShowDropdown(false);
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-2xl mt-1">{getNotificationIcon(notification.type)}</span>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <p className={`text-sm font-semibold text-gray-800 ${!notification.is_read ? 'font-bold' : ''}`}>
                            {notification.title}
                          </p>
                          {!notification.is_read && (
                            <span className="flex-shrink-0 w-2 h-2 bg-blue-500 rounded-full mt-1"></span>
                          )}
                        </div>
                        <p className="text-sm text-gray-600 mt-1 line-clamp-2">{notification.body}</p>
                        <p className="text-xs text-gray-400 mt-1">{getTimeAgo(notification.created_at)}</p>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer */}
            <div className="px-4 py-3 border-t border-gray-200 bg-gray-50">
              <Link
                to="/notifications"
                className="block text-center text-sm font-semibold text-[#005B9A] hover:text-[#00B8D4] transition-colors"
                onClick={() => setShowDropdown(false)}
              >
                Voir toutes les notifications →
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default NotificationsBell;

