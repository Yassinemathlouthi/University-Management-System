import { useState, useEffect } from 'react';
import { Settings, Save } from 'lucide-react';
import { toast } from 'react-hot-toast';
import admissionsService from '../services/admissionsService';

function MasterSettings() {
  const [rules, setRules] = useState([]);
  const [quotas, setQuotas] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [rulesRes, quotasRes] = await Promise.all([
      admissionsService.getMasterRules(),
      admissionsService.getMasterQuotas()
    ]);

    if (rulesRes.data) setRules(rulesRes.data);
    if (quotasRes.data) setQuotas(quotasRes.data);
    setLoading(false);
  };

  const handleUpdateRule = async (ruleId, minGpa) => {
    const { error } = await admissionsService.updateMasterRule(ruleId, parseFloat(minGpa), null);
    if (error) {
      toast.error('Erreur lors de la mise à jour');
    } else {
      toast.success('Règle mise à jour');
      fetchData();
    }
  };

  const handleUpdateQuota = async (quotaId, total, reserved) => {
    const { error } = await admissionsService.updateMasterQuota(quotaId, parseInt(total), parseInt(reserved));
    if (error) {
      toast.error('Erreur lors de la mise à jour');
    } else {
      toast.success('Quota mis à jour');
      fetchData();
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-7xl mx-auto">
      <div className="mb-6">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-blue-100 rounded-lg">
            <Settings className="h-6 w-6 text-blue-600" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Paramètres Master</h1>
            <p className="text-sm text-gray-500">Configurer les règles et quotas d'admission</p>
          </div>
        </div>
      </div>

      {/* Rules */}
      <div className="bg-white rounded-lg shadow mb-6">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Règles d'Admission</h2>
        </div>
        <div className="p-6">
          <table className="min-w-full">
            <thead>
              <tr className="border-b">
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Département</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">GPA Minimum</th>
                <th className="px-4 py-2 text-right text-sm font-medium text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule) => (
                <tr key={rule.id} className="border-b">
                  <td className="px-4 py-3">{rule.department_name}</td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      step="0.01"
                      defaultValue={rule.min_gpa}
                      onBlur={(e) => handleUpdateRule(rule.id, e.target.value)}
                      className="w-24 px-2 py-1 border border-gray-300 rounded"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button className="text-blue-600 hover:text-blue-700">
                      <Save className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Quotas */}
      <div className="bg-white rounded-lg shadow">
        <div className="p-6 border-b border-gray-200">
          <h2 className="text-lg font-semibold">Quotas par Année</h2>
        </div>
        <div className="p-6">
          <table className="min-w-full">
            <thead>
              <tr className="border-b">
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Département</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Année</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Total</th>
                <th className="px-4 py-2 text-left text-sm font-medium text-gray-700">Réservé</th>
                <th className="px-4 py-2 text-right text-sm font-medium text-gray-700">Actions</th>
              </tr>
            </thead>
            <tbody>
              {quotas.map((quota) => (
                <tr key={quota.id} className="border-b">
                  <td className="px-4 py-3">{quota.department_name}</td>
                  <td className="px-4 py-3">{quota.year}</td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      defaultValue={quota.total}
                      onBlur={(e) => handleUpdateQuota(quota.id, e.target.value, quota.reserved)}
                      className="w-20 px-2 py-1 border border-gray-300 rounded"
                    />
                  </td>
                  <td className="px-4 py-3">
                    <input
                      type="number"
                      defaultValue={quota.reserved}
                      onBlur={(e) => handleUpdateQuota(quota.id, quota.total, e.target.value)}
                      className="w-20 px-2 py-1 border border-gray-300 rounded"
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button className="text-blue-600 hover:text-blue-700">
                      <Save className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default MasterSettings;

