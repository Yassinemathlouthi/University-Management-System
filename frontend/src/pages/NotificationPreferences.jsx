import React, { useState, useEffect } from 'react';
import { Save, Bell, Mail, Smartphone, Clock } from 'lucide-react';

const NotificationPreferences = () => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [preferences, setPreferences] = useState({
    email_enabled: true,
    push_enabled: true,
    sms_enabled: false,
    notification_types: ['all'],
    quiet_hours_start: null,
    quiet_hours_end: null,
    digest_frequency: 'instant'
  });

  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const token = localStorage.getItem('token');
  const NOTIFICATIONS_URL = 'http://localhost:5013';

  useEffect(() => {
    fetchPreferences();
  }, []);

  const fetchPreferences = async () => {
    try {
      const response = await fetch(`${NOTIFICATIONS_URL}/api/notifications/preferences`, {
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-user-id': user.id
        }
      });
      const data = await response.json();
      
      // Parse notification_types if it's a string
      if (typeof data.notification_types === 'string') {
        data.notification_types = JSON.parse(data.notification_types);
      }
      
      setPreferences(data);
    } catch (error) {
      console.error('Failed to fetch preferences:', error);
    } finally {
      setLoading(false);
    }
  };

  const savePreferences = async () => {
    try {
      setSaving(true);
      await fetch(`${NOTIFICATIONS_URL}/api/notifications/preferences`, {
        method: 'PUT',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-user-id': user.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(preferences)
      });
      
      alert('Préférences enregistrées avec succès!');
    } catch (error) {
      console.error('Failed to save preferences:', error);
      alert('Erreur lors de l\'enregistrement des préférences');
    } finally {
      setSaving(false);
    }
  };

  const handleToggle = (field) => {
    setPreferences(prev => ({
      ...prev,
      [field]: !prev[field]
    }));
  };

  const handleNotificationTypeToggle = (type) => {
    setPreferences(prev => {
      const types = [...prev.notification_types];
      
      if (type === 'all') {
        return { ...prev, notification_types: types.includes('all') ? [] : ['all'] };
      }
      
      if (types.includes('all')) {
        return { ...prev, notification_types: [type] };
      }
      
      const index = types.indexOf(type);
      if (index > -1) {
        types.splice(index, 1);
      } else {
        types.push(type);
      }
      
      return { ...prev, notification_types: types };
    });
  };

  const notificationTypes = [
    { value: 'all', label: 'Toutes les notifications', icon: '🔔' },
    { value: 'exam_created', label: 'Nouveaux examens', icon: '📝' },
    { value: 'grade_posted', label: 'Nouvelles notes', icon: '📊' },
    { value: 'task_assigned', label: 'Tâches assignées', icon: '📌' },
    { value: 'pfe_approved', label: 'PFE approuvé/rejeté', icon: '✅' },
    { value: 'defense_scheduled', label: 'Soutenance programmée', icon: '📅' },
    { value: 'attendance_warning', label: 'Alertes d\'absence', icon: '⚠️' }
  ];

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-gray-500">Chargement...</div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="bg-white rounded-lg shadow-lg">
        {/* Header */}
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Bell className="text-blue-600" />
            Préférences de notification
          </h1>
          <p className="text-gray-600 mt-2">
            Configurez comment vous souhaitez recevoir les notifications
          </p>
        </div>

        <div className="p-6 space-y-8">
          {/* Delivery Methods */}
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">
              Méthodes de livraison
            </h2>
            
            <div className="space-y-4">
              {/* Email */}
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <Mail className="text-blue-600" size={24} />
                  <div>
                    <h3 className="font-medium text-gray-800">Email</h3>
                    <p className="text-sm text-gray-600">Recevoir les notifications par email</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.email_enabled}
                    onChange={() => handleToggle('email_enabled')}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* Push Notifications */}
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <Bell className="text-green-600" size={24} />
                  <div>
                    <h3 className="font-medium text-gray-800">Notifications Push</h3>
                    <p className="text-sm text-gray-600">Recevoir les notifications dans le navigateur</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.push_enabled}
                    onChange={() => handleToggle('push_enabled')}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>

              {/* SMS */}
              <div className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center gap-3">
                  <Smartphone className="text-purple-600" size={24} />
                  <div>
                    <h3 className="font-medium text-gray-800">SMS</h3>
                    <p className="text-sm text-gray-600">Recevoir les notifications urgentes par SMS</p>
                  </div>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={preferences.sms_enabled}
                    onChange={() => handleToggle('sms_enabled')}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                </label>
              </div>
            </div>
          </div>

          {/* Notification Types */}
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">
              Types de notifications
            </h2>
            
            <div className="space-y-2">
              {notificationTypes.map((type) => (
                <label
                  key={type.value}
                  className="flex items-center p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors"
                >
                  <input
                    type="checkbox"
                    checked={preferences.notification_types.includes(type.value) || preferences.notification_types.includes('all')}
                    onChange={() => handleNotificationTypeToggle(type.value)}
                    disabled={preferences.notification_types.includes('all') && type.value !== 'all'}
                    className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                  />
                  <span className="ml-3 text-xl">{type.icon}</span>
                  <span className="ml-2 text-gray-800">{type.label}</span>
                </label>
              ))}
            </div>
          </div>

          {/* Quiet Hours */}
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center gap-2">
              <Clock size={20} />
              Heures silencieuses
            </h2>
            <p className="text-sm text-gray-600 mb-4">
              Ne pas recevoir de notifications pendant ces heures
            </p>
            
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Début
                </label>
                <input
                  type="time"
                  value={preferences.quiet_hours_start || ''}
                  onChange={(e) => setPreferences(prev => ({ ...prev, quiet_hours_start: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Fin
                </label>
                <input
                  type="time"
                  value={preferences.quiet_hours_end || ''}
                  onChange={(e) => setPreferences(prev => ({ ...prev, quiet_hours_end: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Digest Frequency */}
          <div>
            <h2 className="text-lg font-semibold text-gray-800 mb-4">
              Fréquence des résumés
            </h2>
            
            <select
              value={preferences.digest_frequency}
              onChange={(e) => setPreferences(prev => ({ ...prev, digest_frequency: e.target.value }))}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="instant">Instantané (recommandé)</option>
              <option value="daily">Résumé quotidien</option>
              <option value="weekly">Résumé hebdomadaire</option>
            </select>
          </div>
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-200 flex justify-end">
          <button
            onClick={savePreferences}
            disabled={saving}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2 transition-colors"
          >
            <Save size={20} />
            {saving ? 'Enregistrement...' : 'Enregistrer les préférences'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default NotificationPreferences;
