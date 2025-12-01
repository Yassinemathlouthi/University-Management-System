import React, { useState, useEffect } from 'react';
import { Send, Users, Building, GraduationCap, UserCheck } from 'lucide-react';

const AdminBulkNotifications = () => {
  const [sending, setSending] = useState(false);
  const [targetType, setTargetType] = useState('all');
  const [targetIds, setTargetIds] = useState([]);
  const [notificationType, setNotificationType] = useState('announcement');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [departments, setDepartments] = useState([]);
  const [programs, setPrograms] = useState([]);

  const user = JSON.parse(localStorage.getItem('user') || '{}');
  const token = localStorage.getItem('token');
  const NOTIFICATIONS_URL = 'http://localhost:5013';
  const DEPT_URL = 'http://localhost:5002';

  useEffect(() => {
    fetchDepartments();
    fetchPrograms();
  }, []);

  const fetchDepartments = async () => {
    try {
      const response = await fetch(`${DEPT_URL}/api/departments`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setDepartments(data);
    } catch (error) {
      console.error('Failed to fetch departments:', error);
    }
  };

  const fetchPrograms = async () => {
    try {
      const response = await fetch(`${DEPT_URL}/api/programs`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await response.json();
      setPrograms(data);
    } catch (error) {
      console.error('Failed to fetch programs:', error);
    }
  };

  const handleSend = async () => {
    if (!title || !body) {
      alert('Le titre et le message sont requis');
      return;
    }

    if ((targetType === 'department' || targetType === 'program' || targetType === 'role') && targetIds.length === 0) {
      alert('Veuillez sélectionner au moins une cible');
      return;
    }

    try {
      setSending(true);
      const response = await fetch(`${NOTIFICATIONS_URL}/api/notifications/bulk`, {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${token}`,
          'x-user-id': user.id,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          targetType,
          targetIds: targetType === 'all' ? [] : targetIds,
          type: notificationType,
          title,
          body,
          meta: JSON.stringify({ sender: user.id, sentAt: new Date().toISOString() })
        })
      });

      const data = await response.json();
      
      if (data.success) {
        alert(`Notification envoyée avec succès à ${data.recipientCount} utilisateurs!`);
        setTitle('');
        setBody('');
        setTargetIds([]);
      } else {
        alert('Erreur lors de l\'envoi de la notification');
      }
    } catch (error) {
      console.error('Failed to send bulk notification:', error);
      alert('Erreur lors de l\'envoi de la notification');
    } finally {
      setSending(false);
    }
  };

  const handleTargetIdToggle = (id) => {
    setTargetIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  return (
    <div className="container mx-auto px-4 py-8 max-w-4xl">
      <div className="bg-white rounded-lg shadow-lg">
        {/* Header */}
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
            <Send className="text-blue-600" />
            Envoyer une notification groupée
          </h1>
          <p className="text-gray-600 mt-2">
            Envoyez des annonces à plusieurs utilisateurs simultanément
          </p>
        </div>

        <div className="p-6 space-y-6">
          {/* Target Type Selection */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-3">
              Destinataires
            </label>
            
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              <button
                onClick={() => { setTargetType('all'); setTargetIds([]); }}
                className={`p-4 border-2 rounded-lg flex flex-col items-center gap-2 transition-all ${
                  targetType === 'all'
                    ? 'border-blue-600 bg-blue-50 text-blue-600'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <Users size={24} />
                <span className="text-sm font-medium">Tous les utilisateurs</span>
              </button>

              <button
                onClick={() => { setTargetType('role'); setTargetIds([]); }}
                className={`p-4 border-2 rounded-lg flex flex-col items-center gap-2 transition-all ${
                  targetType === 'role'
                    ? 'border-blue-600 bg-blue-50 text-blue-600'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <UserCheck size={24} />
                <span className="text-sm font-medium">Par rôle</span>
              </button>

              <button
                onClick={() => { setTargetType('department'); setTargetIds([]); }}
                className={`p-4 border-2 rounded-lg flex flex-col items-center gap-2 transition-all ${
                  targetType === 'department'
                    ? 'border-blue-600 bg-blue-50 text-blue-600'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <Building size={24} />
                <span className="text-sm font-medium">Par département</span>
              </button>

              <button
                onClick={() => { setTargetType('program'); setTargetIds([]); }}
                className={`p-4 border-2 rounded-lg flex flex-col items-center gap-2 transition-all ${
                  targetType === 'program'
                    ? 'border-blue-600 bg-blue-50 text-blue-600'
                    : 'border-gray-200 hover:border-gray-300'
                }`}
              >
                <GraduationCap size={24} />
                <span className="text-sm font-medium">Par filière</span>
              </button>
            </div>
          </div>

          {/* Role Selection */}
          {targetType === 'role' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Sélectionnez les rôles
              </label>
              <div className="space-y-2">
                {['student', 'teacher', 'staff', 'admin'].map(role => (
                  <label key={role} className="flex items-center p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100">
                    <input
                      type="checkbox"
                      checked={targetIds.includes(role)}
                      onChange={() => handleTargetIdToggle(role)}
                      className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <span className="ml-3 text-gray-800 capitalize">{role}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Department Selection */}
          {targetType === 'department' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Sélectionnez les départements
              </label>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {departments.map(dept => (
                  <label key={dept.id} className="flex items-center p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100">
                    <input
                      type="checkbox"
                      checked={targetIds.includes(dept.id)}
                      onChange={() => handleTargetIdToggle(dept.id)}
                      className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <span className="ml-3 text-gray-800">{dept.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Program Selection */}
          {targetType === 'program' && (
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Sélectionnez les filières
              </label>
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {programs.map(prog => (
                  <label key={prog.id} className="flex items-center p-3 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100">
                    <input
                      type="checkbox"
                      checked={targetIds.includes(prog.id)}
                      onChange={() => handleTargetIdToggle(prog.id)}
                      className="w-4 h-4 text-blue-600 bg-gray-100 border-gray-300 rounded focus:ring-blue-500"
                    />
                    <span className="ml-3 text-gray-800">{prog.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Notification Type */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Type de notification
            </label>
            <select
              value={notificationType}
              onChange={(e) => setNotificationType(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            >
              <option value="announcement">📢 Annonce</option>
              <option value="alert">⚠️ Alerte</option>
              <option value="info">ℹ️ Information</option>
              <option value="reminder">🔔 Rappel</option>
            </select>
          </div>

          {/* Title */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Titre *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Réunion importante demain"
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
          </div>

          {/* Message Body */}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Message *
            </label>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder="Écrivez votre message ici..."
              rows={6}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
            />
            <p className="mt-2 text-sm text-gray-500">
              {body.length} / 500 caractères
            </p>
          </div>

          {/* Preview */}
          {(title || body) && (
            <div className="p-4 bg-gray-50 rounded-lg">
              <h3 className="text-sm font-medium text-gray-700 mb-2">Aperçu</h3>
              <div className="bg-white p-4 rounded-lg border border-gray-200">
                <div className="flex items-start gap-3">
                  <span className="text-2xl">🔔</span>
                  <div>
                    <h4 className="font-semibold text-gray-800">{title || 'Titre'}</h4>
                    <p className="text-sm text-gray-600 mt-1 whitespace-pre-wrap">
                      {body || 'Votre message apparaîtra ici'}
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-6 border-t border-gray-200 flex justify-between items-center">
          <p className="text-sm text-gray-600">
            {targetType === 'all' ? (
              'Sera envoyé à tous les utilisateurs actifs'
            ) : targetIds.length > 0 ? (
              `Sera envoyé à ${targetIds.length} ${targetType === 'role' ? 'rôle(s)' : targetType === 'department' ? 'département(s)' : 'filière(s)'}`
            ) : (
              'Sélectionnez les destinataires'
            )}
          </p>
          <button
            onClick={handleSend}
            disabled={sending || !title || !body}
            className="px-6 py-3 bg-blue-600 text-white rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed flex items-center gap-2 transition-colors"
          >
            <Send size={20} />
            {sending ? 'Envoi en cours...' : 'Envoyer la notification'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default AdminBulkNotifications;
