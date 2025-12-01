import { useState, useEffect } from 'react';
import { FileText, CheckCircle, XCircle, Clock } from 'lucide-react';
import { toast } from 'react-hot-toast';
import schedulesService from '../services/schedulesService';
import directorsService from '../services/directorsService';

function ScheduleProposals() {
  const [myDepartments, setMyDepartments] = useState([]);
  const [selectedDept, setSelectedDept] = useState(null);
  const [proposals, setProposals] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchMyDepartments();
  }, []);

  useEffect(() => {
    if (selectedDept) {
      fetchProposals();
    }
  }, [selectedDept]);

  const fetchMyDepartments = async () => {
    const { data, error } = await directorsService.getMyDepartments();
    if (!error && data) {
      setMyDepartments(data || []);
      if (data.length > 0) {
        setSelectedDept(data[0].department_id);
      }
    }
    setLoading(false);
  };

  const fetchProposals = async () => {
    if (!selectedDept) return;
    const { data, error } = await schedulesService.getDepartmentProposals(selectedDept);
    if (!error && data) {
      setProposals(data);
    }
  };

  const handleApprove = async (proposalId) => {
    const { error } = await schedulesService.approveProposal(proposalId, 'Approuvé');
    if (error) {
      toast.error('Erreur lors de l\'approbation');
    } else {
      toast.success('Proposition approuvée');
      fetchProposals();
    }
  };

  const handleReject = async (proposalId) => {
    const comment = prompt('Commentaire (optionnel):');
    const { error } = await schedulesService.rejectProposal(proposalId, comment || 'Refusé');
    if (error) {
      toast.error('Erreur lors du refus');
    } else {
      toast.success('Proposition refusée');
      fetchProposals();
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
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-100 rounded-lg">
              <FileText className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">Propositions d'Emploi</h1>
              <p className="text-sm text-gray-500">Approuver ou refuser les modifications</p>
            </div>
          </div>

          {myDepartments.length > 1 && (
            <select
              value={selectedDept || ''}
              onChange={(e) => setSelectedDept(e.target.value)}
              className="px-4 py-2 border border-gray-300 rounded-lg"
            >
              {myDepartments.map((dept) => (
                <option key={dept.department_id} value={dept.department_id}>
                  {dept.department_code}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow">
        {proposals.length === 0 ? (
          <div className="p-12 text-center text-gray-500">
            <FileText className="h-16 w-16 mx-auto mb-4 text-gray-300" />
            <p>Aucune proposition en attente</p>
          </div>
        ) : (
          <div className="divide-y divide-gray-200">
            {proposals.map((proposal) => (
              <div key={proposal.id} className="p-6">
                <div className="flex items-start justify-between mb-4">
                  <div>
                    <h3 className="font-semibold text-gray-900">{proposal.teacher_name}</h3>
                    <p className="text-sm text-gray-500">
                      {new Date(proposal.created_at).toLocaleDateString('fr-FR')}
                    </p>
                  </div>
                  <span className={`px-3 py-1 rounded text-sm font-medium ${
                    proposal.status === 'pending' ? 'bg-yellow-100 text-yellow-800' :
                    proposal.status === 'approved' ? 'bg-green-100 text-green-800' :
                    'bg-red-100 text-red-800'
                  }`}>
                    {proposal.status === 'pending' ? 'En attente' :
                     proposal.status === 'approved' ? 'Approuvé' : 'Refusé'}
                  </span>
                </div>

                <div className="bg-gray-50 p-4 rounded-lg mb-4">
                  <pre className="text-sm text-gray-700 whitespace-pre-wrap">
                    {JSON.stringify(proposal.payload, null, 2)}
                  </pre>
                </div>

                {proposal.status === 'pending' && (
                  <div className="flex gap-3">
                    <button
                      onClick={() => handleApprove(proposal.id)}
                      className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                    >
                      <CheckCircle className="h-4 w-4" />
                      Approuver
                    </button>
                    <button
                      onClick={() => handleReject(proposal.id)}
                      className="flex items-center gap-2 px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
                    >
                      <XCircle className="h-4 w-4" />
                      Refuser
                    </button>
                  </div>
                )}

                {proposal.review_comment && (
                  <div className="mt-4 p-3 bg-blue-50 rounded-lg">
                    <p className="text-sm text-blue-700">{proposal.review_comment}</p>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default ScheduleProposals;

