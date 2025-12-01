import React, { useState, useEffect } from 'react';
import { Bell, CheckCircle, Circle, AlertCircle, RefreshCw } from 'lucide-react';
import { notificationsService } from '../services/notificationsService';
import toast from 'react-hot-toast';

const Notifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all'); // 'all' or 'unread'
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, pages: 1 });

  useEffect(() => {
    fetchNotifications();
  }, [filter, pagination.page]);

  const fetchNotifications = async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: err } = await notificationsService.getNotifications(
        pagination.page,
        pagination.limit,
        filter === 'unread'
      );
      if (data) {
        setNotifications(data.notifications || []);
        setPagination(prev => ({ ...prev, ...data.pagination }));
        setError(null);
      } else if (err) {
        setError('Erreur lors du chargement des notifications');
        console.error('Error fetching notifications:', err);
        // Keep existing notifications if available
      }
    } catch (err) {
      setError('Erreur lors du chargement des notifications');
      console.error('Error fetching notifications:', err);
      // Keep existing notifications if available
    } finally {
      setLoading(false);
    }
  };

  const handleMarkAsRead = async (notificationId) => {
    const { error } = await notificationsService.markAsRead(notificationId);
    if (!error) {
      setNotifications(prev =>
        prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n)
      );
      toast.success('Notification marquée comme lue');
    }
  };

  const handleMarkAllAsRead = async () => {
    const { error } = await notificationsService.markAllAsRead();
    if (!error) {
      setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
      toast.success('Toutes les notifications marquées comme lues');
    }
  };

  const getNotificationIcon = (type) => {
    switch (type) {
      case 'absence':
        return { icon: '✋', color: 'text-red-500' };
      case 'schedule_change':
        return { icon: '📅', color: 'text-blue-500' };
      case 'grade_posted':
        return { icon: '📊', color: 'text-green-500' };
      case 'elimination_warning':
        return { icon: '⚠️', color: 'text-orange-500' };
      default:
        return { icon: '📢', color: 'text-gray-500' };
    }
  };

  const getTypeLabel = (type) => {
    switch (type) {
      case 'absence':
        return 'Absence';
      case 'schedule_change':
        return 'Emploi du temps';
      case 'grade_posted':
        return 'Note';
      case 'elimination_warning':
        return 'Avertissement';
      default:
        return 'Général';
    }
  };

  const unreadCount = notifications.filter(n => !n.is_read).length;

  return (
    <div>
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-800 mb-2">Notifications</h1>
        <p className="text-gray-600">Gérez vos notifications et restez informé</p>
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
              onClick={fetchNotifications}
              className="px-4 py-2 bg-yellow-600 text-white rounded-lg hover:bg-yellow-700 transition-colors flex items-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              Réessayer
            </button>
          </div>
        </div>
      )}

      {/* Filters and Actions */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex gap-2">
          <button
            onClick={() => { setFilter('all'); setPagination(prev => ({ ...prev, page: 1 })); }}
            className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
              filter === 'all'
                ? 'bg-[#005B9A] text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Toutes
          </button>
          <button
            onClick={() => { setFilter('unread'); setPagination(prev => ({ ...prev, page: 1 })); }}
            className={`px-4 py-2 rounded-lg font-semibold transition-colors ${
              filter === 'unread'
                ? 'bg-[#005B9A] text-white'
                : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
            }`}
          >
            Non lues {filter === 'all' && unreadCount > 0 && `(${unreadCount})`}
          </button>
        </div>

        {unreadCount > 0 && (
          <button
            onClick={handleMarkAllAsRead}
            className="flex items-center gap-2 px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors font-semibold"
          >
            <CheckCircle size={20} />
            Tout marquer comme lu
          </button>
        )}
      </div>

      {/* Notifications List */}
      {loading ? (
        <div className="flex items-center justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#005B9A]"></div>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-white rounded-2xl p-12 text-center shadow-lg">
          <Bell className="mx-auto mb-4 opacity-50" size={64} />
          <h3 className="text-xl font-semibold text-gray-800 mb-2">
            {filter === 'unread' ? 'Aucune notification non lue' : 'Aucune notification'}
          </h3>
          <p className="text-gray-600">
            {filter === 'unread'
              ? 'Toutes vos notifications ont été lues'
              : 'Vous n\'avez pas encore reçu de notifications'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {notifications.map((notification) => {
            const { icon, color } = getNotificationIcon(notification.type);
            return (
              <div
                key={notification.id}
                className={`bg-white rounded-xl p-5 shadow-md hover:shadow-lg transition-all border ${
                  !notification.is_read
                    ? 'border-l-4 border-l-blue-500 bg-blue-50'
                    : 'border-gray-200'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div className={`text-4xl ${color}`}>{icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-4 mb-2">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-1">
                          <span className="px-3 py-1 bg-gray-100 text-gray-700 text-xs font-semibold rounded-full">
                            {getTypeLabel(notification.type)}
                          </span>
                          {!notification.is_read && (
                            <span className="flex items-center gap-1 text-blue-600 text-sm font-semibold">
                              <Circle size={8} className="fill-current" />
                              Non lu
                            </span>
                          )}
                        </div>
                        <h3 className="text-lg font-bold text-gray-800 mb-2">
                          {notification.title}
                        </h3>
                        <p className="text-gray-700 leading-relaxed">{notification.body}</p>
                      </div>
                    </div>
                    <div className="flex items-center justify-between mt-3">
                      <span className="text-sm text-gray-500">
                        {new Date(notification.created_at).toLocaleString('fr-FR', {
                          day: 'numeric',
                          month: 'long',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit'
                        })}
                      </span>
                      {!notification.is_read && (
                        <button
                          onClick={() => handleMarkAsRead(notification.id)}
                          className="flex items-center gap-2 px-3 py-1 text-sm font-semibold text-blue-600 hover:text-blue-800 hover:bg-blue-50 rounded-lg transition-colors"
                        >
                          <CheckCircle size={16} />
                          Marquer comme lu
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {pagination.pages > 1 && (
        <div className="mt-8 flex items-center justify-center gap-2">
          <button
            onClick={() => setPagination(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
            disabled={pagination.page === 1}
            className="px-4 py-2 bg-white border border-gray-300 rounded-lg font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Précédent
          </button>
          <span className="px-4 py-2 text-gray-700 font-semibold">
            Page {pagination.page} sur {pagination.pages}
          </span>
          <button
            onClick={() => setPagination(prev => ({ ...prev, page: Math.min(prev.pages, prev.page + 1) }))}
            disabled={pagination.page === pagination.pages}
            className="px-4 py-2 bg-white border border-gray-300 rounded-lg font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
          >
            Suivant
          </button>
        </div>
      )}
    </div>
  );
};

export default Notifications;

