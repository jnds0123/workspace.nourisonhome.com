import { useState, useEffect, useCallback, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Loader2, X, DollarSign, LayoutGrid, List, GripVertical, Calendar, User } from 'lucide-react';
import toast from 'react-hot-toast';
import { crmApi } from '../api/crm';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

const PRIORITIES = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'urgent', label: 'Urgent' },
];

const PRIORITY_BADGE = {
  low: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  medium: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  high: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  urgent: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400',
};

function formatCurrency(amount) {
  if (amount == null) return '-';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
}

function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString();
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

export function CRMDealsPage() {
  const navigate = useNavigate();
  const { agent } = useAuth();
  const [deals, setDeals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [pipelines, setPipelines] = useState([]);
  const [selectedPipeline, setSelectedPipeline] = useState('');
  const [stages, setStages] = useState([]);
  const [viewMode, setViewMode] = useState('board');
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [agents, setAgents] = useState([]);
  const [contacts, setContacts] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [contactSearch, setContactSearch] = useState('');
  const [companySearch, setCompanySearch] = useState('');
  const [dragDealId, setDragDealId] = useState(null);
  const [form, setForm] = useState({
    name: '', amount: '', pipeline_id: '', stage_id: '', contact_id: '', company_id: '',
    close_date: '', priority: 'medium', owner_agent_id: '', description: '',
  });

  // Fetch pipelines on mount
  useEffect(() => {
    crmApi.listPipelines().then(data => {
      const list = Array.isArray(data) ? data : data.pipelines || [];
      setPipelines(list);
      if (list.length > 0 && !selectedPipeline) {
        setSelectedPipeline(String(list[0].id));
      }
    }).catch(() => {});
  }, []);

  // Build stages from selected pipeline
  useEffect(() => {
    if (!selectedPipeline || pipelines.length === 0) return;
    const p = pipelines.find(p => String(p.id) === selectedPipeline);
    if (p?.stages) {
      setStages(p.stages.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)));
    } else {
      setStages([]);
    }
  }, [selectedPipeline, pipelines]);

  const fetchDeals = useCallback(async () => {
    if (!selectedPipeline) return;
    try {
      setLoading(true);
      const data = await crmApi.listDeals({ pipeline_id: selectedPipeline, limit: 200 });
      setDeals(Array.isArray(data) ? data : data.deals || []);
    } catch (e) {
      toast.error(e.message || 'Failed to load deals');
    } finally {
      setLoading(false);
    }
  }, [selectedPipeline]);

  useEffect(() => { fetchDeals(); }, [fetchDeals]);

  useEffect(() => {
    apiClient.get('/agents').then(r => {
      setAgents(Array.isArray(r.data) ? r.data : r.data.agents || []);
    }).catch(() => {});
  }, []);

  useEffect(() => {
    if (!showCreate) return;
    crmApi.listContacts({ limit: 100 }).then(data => {
      setContacts(Array.isArray(data) ? data : data.contacts || []);
    }).catch(() => {});
    crmApi.listCompanies({ limit: 100 }).then(data => {
      setCompanies(Array.isArray(data) ? data : data.companies || []);
    }).catch(() => {});
  }, [showCreate]);

  // Form pipeline stages
  const formPipelineStages = (() => {
    const pid = form.pipeline_id || selectedPipeline;
    const p = pipelines.find(p => String(p.id) === String(pid));
    return p?.stages?.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)) || [];
  })();

  const filteredContacts = contacts.filter(c =>
    !contactSearch || `${c.first_name} ${c.last_name} ${c.email}`.toLowerCase().includes(contactSearch.toLowerCase())
  );

  const filteredCompanies = companies.filter(c =>
    !companySearch || c.name?.toLowerCase().includes(companySearch.toLowerCase())
  );

  const resetForm = () => {
    setForm({
      name: '', amount: '', pipeline_id: selectedPipeline, stage_id: '', contact_id: '', company_id: '',
      close_date: '', priority: 'medium', owner_agent_id: '', description: '',
    });
    setContactSearch('');
    setCompanySearch('');
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) { toast.error('Deal name is required'); return; }
    try {
      setCreating(true);
      const payload = { ...form };
      if (payload.amount) payload.amount = parseFloat(payload.amount);
      else delete payload.amount;
      if (!payload.pipeline_id) payload.pipeline_id = selectedPipeline;
      if (!payload.stage_id && formPipelineStages.length) payload.stage_id = formPipelineStages[0].id;
      if (!payload.owner_agent_id) payload.owner_agent_id = agent?.id;
      if (!payload.contact_id) delete payload.contact_id;
      if (!payload.company_id) delete payload.company_id;
      if (!payload.close_date) delete payload.close_date;
      if (!payload.description) delete payload.description;
      const created = await crmApi.createDeal(payload);
      toast.success('Deal created');
      setShowCreate(false);
      resetForm();
      if (created?.id) {
        navigate(`/crm/deals/${created.id}`);
      } else {
        fetchDeals();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to create deal');
    } finally {
      setCreating(false);
    }
  };

  // Drag & drop handlers
  const handleDragStart = (e, dealId) => {
    setDragDealId(dealId);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dealId);
  };

  const handleDragOver = (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  };

  const handleDrop = async (e, stageId) => {
    e.preventDefault();
    const dealId = e.dataTransfer.getData('text/plain') || dragDealId;
    if (!dealId) return;
    setDragDealId(null);
    const deal = deals.find(d => String(d.id) === String(dealId));
    if (!deal || String(deal.stage_id) === String(stageId)) return;
    // Optimistic update
    setDeals(prev => prev.map(d => String(d.id) === String(dealId) ? { ...d, stage_id: stageId } : d));
    try {
      await crmApi.moveDeal(dealId, { stage_id: stageId });
    } catch (e) {
      toast.error(e.message || 'Failed to move deal');
      fetchDeals();
    }
  };

  // Group deals by stage for board view
  const dealsByStage = stages.reduce((acc, stage) => {
    acc[stage.id] = deals.filter(d => String(d.stage_id) === String(stage.id));
    return acc;
  }, {});

  const stageTotal = (stageId) => {
    const stageDeals = dealsByStage[stageId] || [];
    return stageDeals.reduce((sum, d) => sum + (parseFloat(d.amount) || 0), 0);
  };

  return (
    <div className="p-6 h-full flex flex-col">
      {/* Header */}
      <div className="flex items-center justify-between mb-6 flex-shrink-0">
        <div className="flex items-center gap-4">
          <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Deals</h1>
          {pipelines.length > 1 && (
            <select
              value={selectedPipeline}
              onChange={e => setSelectedPipeline(e.target.value)}
              className="px-3 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100"
            >
              {pipelines.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          )}
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-gray-100 dark:bg-gray-700 rounded-lg p-0.5">
            <button
              onClick={() => setViewMode('board')}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${viewMode === 'board' ? 'bg-white dark:bg-gray-600 shadow text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 text-sm rounded-md transition-colors ${viewMode === 'list' ? 'bg-white dark:bg-gray-600 shadow text-gray-900 dark:text-gray-100' : 'text-gray-500 dark:text-gray-400'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
          <button onClick={() => { setShowCreate(true); resetForm(); }} className="btn-primary flex items-center gap-2">
            <Plus className="w-4 h-4" />
            Add Deal
          </button>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        </div>
      ) : stages.length === 0 ? (
        <div className="text-center py-20">
          <DollarSign className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-1">No pipeline stages</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">Configure pipeline stages in CRM settings to get started.</p>
        </div>
      ) : viewMode === 'board' ? (
        /* Board View */
        <div className="flex gap-4 overflow-x-auto flex-1 pb-4">
          {stages.map(stage => (
            <div
              key={stage.id}
              className="flex-shrink-0 w-72 flex flex-col bg-gray-50 dark:bg-gray-900 rounded-xl"
              onDragOver={handleDragOver}
              onDrop={e => handleDrop(e, stage.id)}
            >
              {/* Stage Header */}
              <div className="px-3 py-3 border-b border-gray-200 dark:border-gray-700">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 truncate">
                    {stage.name}
                  </h3>
                  <span className="text-xs text-gray-400 dark:text-gray-500 ml-2">
                    {(dealsByStage[stage.id] || []).length}
                  </span>
                </div>
                <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5 font-medium">
                  {formatCurrency(stageTotal(stage.id))}
                </p>
              </div>

              {/* Deal Cards */}
              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {(dealsByStage[stage.id] || []).length === 0 ? (
                  <div className="text-center py-8 text-xs text-gray-400 dark:text-gray-500">
                    Drop deals here
                  </div>
                ) : (
                  (dealsByStage[stage.id] || []).map(deal => (
                    <div
                      key={deal.id}
                      draggable
                      onDragStart={e => handleDragStart(e, deal.id)}
                      onClick={() => navigate(`/crm/deals/${deal.id}`)}
                      className="bg-white dark:bg-gray-800 rounded-lg p-3 border border-gray-200 dark:border-gray-700 cursor-pointer hover:shadow-md transition-shadow group"
                    >
                      <div className="flex items-start justify-between mb-1">
                        <h4 className="text-sm font-medium text-gray-900 dark:text-gray-100 line-clamp-2">
                          {deal.name}
                        </h4>
                        <GripVertical className="w-4 h-4 text-gray-300 dark:text-gray-600 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <p className="text-sm font-semibold text-blue-600 dark:text-blue-400 mb-2">
                        {formatCurrency(deal.amount)}
                      </p>
                      {(deal.company_name || deal.company?.name) && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mb-1">
                          {deal.company_name || deal.company?.name}
                        </p>
                      )}
                      {(deal.contact_name || deal.contact?.first_name) && (
                        <p className="text-xs text-gray-500 dark:text-gray-400 truncate mb-1">
                          {deal.contact_name || `${deal.contact?.first_name || ''} ${deal.contact?.last_name || ''}`.trim()}
                        </p>
                      )}
                      <div className="flex items-center justify-between mt-2">
                        {deal.close_date && (
                          <span className="flex items-center gap-1 text-xs text-gray-400">
                            <Calendar className="w-3 h-3" />
                            {formatDate(deal.close_date)}
                          </span>
                        )}
                        {(deal.owner_name || deal.owner?.name) && (
                          <span className="flex items-center justify-center w-6 h-6 rounded-full bg-blue-100 dark:bg-blue-900/30 text-xs font-medium text-blue-700 dark:text-blue-400" title={deal.owner_name || deal.owner?.name}>
                            {getInitials(deal.owner_name || deal.owner?.name)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        /* List View */
        <div className="overflow-x-auto bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-200 dark:border-gray-700">
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Name</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Amount</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Stage</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Company</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Contact</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Close Date</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Owner</th>
                <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Priority</th>
              </tr>
            </thead>
            <tbody>
              {deals.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-gray-400 dark:text-gray-500">
                    No deals in this pipeline yet.
                  </td>
                </tr>
              ) : (
                deals.map(d => {
                  const stageName = stages.find(s => String(s.id) === String(d.stage_id))?.name || '-';
                  return (
                    <tr
                      key={d.id}
                      onClick={() => navigate(`/crm/deals/${d.id}`)}
                      className="border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer transition-colors"
                    >
                      <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{d.name}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400 font-medium">{formatCurrency(d.amount)}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{stageName}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{d.company_name || d.company?.name || '-'}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">
                        {d.contact_name || (d.contact ? `${d.contact.first_name || ''} ${d.contact.last_name || ''}`.trim() : '-')}
                      </td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{formatDate(d.close_date)}</td>
                      <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{d.owner_name || d.owner?.name || '-'}</td>
                      <td className="px-4 py-3">
                        {d.priority && (
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${PRIORITY_BADGE[d.priority] || PRIORITY_BADGE.medium}`}>
                            {d.priority}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Create Deal Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { setShowCreate(false); resetForm(); }} />
          <div className="relative bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto mx-4">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Add Deal</h2>
              <button onClick={() => { setShowCreate(false); resetForm(); }} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Deal Name *</label>
                <input
                  type="text" required value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Amount</label>
                  <input
                    type="number" step="0.01" min="0" value={form.amount}
                    onChange={e => setForm(f => ({ ...f, amount: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Close Date</label>
                  <input
                    type="date" value={form.close_date}
                    onChange={e => setForm(f => ({ ...f, close_date: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Pipeline</label>
                  <select
                    value={form.pipeline_id || selectedPipeline}
                    onChange={e => setForm(f => ({ ...f, pipeline_id: e.target.value, stage_id: '' }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    {pipelines.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Stage</label>
                  <select
                    value={form.stage_id}
                    onChange={e => setForm(f => ({ ...f, stage_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">First stage</option>
                    {formPipelineStages.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </select>
                </div>
              </div>
              {/* Contact search */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Contact</label>
                <div className="relative">
                  <input
                    type="text" placeholder="Search contacts..."
                    value={contactSearch}
                    onChange={e => setContactSearch(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  {contactSearch && filteredContacts.length > 0 && !form.contact_id && (
                    <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                      {filteredContacts.slice(0, 10).map(c => (
                        <button key={c.id} type="button"
                          onClick={() => { setForm(f => ({ ...f, contact_id: c.id })); setContactSearch(`${c.first_name} ${c.last_name}`); }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-900 dark:text-gray-100">
                          {c.first_name} {c.last_name} {c.email ? `(${c.email})` : ''}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {form.contact_id && (
                  <button type="button" onClick={() => { setForm(f => ({ ...f, contact_id: '' })); setContactSearch(''); }}
                    className="mt-1 text-xs text-red-500 hover:text-red-600">Clear contact</button>
                )}
              </div>
              {/* Company search */}
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Company</label>
                <div className="relative">
                  <input
                    type="text" placeholder="Search companies..."
                    value={companySearch}
                    onChange={e => setCompanySearch(e.target.value)}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  {companySearch && filteredCompanies.length > 0 && !form.company_id && (
                    <div className="absolute z-10 mt-1 w-full bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg shadow-lg max-h-40 overflow-y-auto">
                      {filteredCompanies.slice(0, 10).map(c => (
                        <button key={c.id} type="button"
                          onClick={() => { setForm(f => ({ ...f, company_id: c.id })); setCompanySearch(c.name); }}
                          className="w-full text-left px-3 py-2 text-sm hover:bg-gray-100 dark:hover:bg-gray-600 text-gray-900 dark:text-gray-100">
                          {c.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
                {form.company_id && (
                  <button type="button" onClick={() => { setForm(f => ({ ...f, company_id: '' })); setCompanySearch(''); }}
                    className="mt-1 text-xs text-red-500 hover:text-red-600">Clear company</button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Priority</label>
                  <select
                    value={form.priority}
                    onChange={e => setForm(f => ({ ...f, priority: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    {PRIORITIES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Owner</label>
                  <select
                    value={form.owner_agent_id}
                    onChange={e => setForm(f => ({ ...f, owner_agent_id: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Assign to me</option>
                    {agents.map(a => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
                <textarea
                  value={form.description} rows={3}
                  onChange={e => setForm(f => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
                />
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setShowCreate(false); resetForm(); }}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
                  Cancel
                </button>
                <button type="submit" disabled={creating}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                  {creating ? 'Creating...' : 'Create Deal'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
