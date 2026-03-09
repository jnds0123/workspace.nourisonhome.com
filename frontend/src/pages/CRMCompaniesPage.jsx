import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Search, Loader2, X, Building2, ChevronLeft, ChevronRight } from 'lucide-react';
import toast from 'react-hot-toast';
import { crmApi } from '../api/crm';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';

const INDUSTRIES = [
  'Technology', 'Healthcare', 'Finance', 'Manufacturing', 'Retail',
  'Education', 'Real Estate', 'Hospitality', 'Transportation', 'Energy',
  'Media', 'Telecommunications', 'Construction', 'Agriculture', 'Automotive',
  'Consulting', 'Legal', 'Non-Profit', 'Government', 'Other',
];

export function CRMCompaniesPage() {
  const navigate = useNavigate();
  const { agent } = useAuth();
  const [companies, setCompanies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [agents, setAgents] = useState([]);
  const [form, setForm] = useState({
    name: '', domain: '', industry: '', phone: '', website: '',
    address_street: '', address_city: '', address_state: '', address_zip: '', address_country: '',
    owner_agent_id: '',
  });

  const fetchCompanies = useCallback(async () => {
    try {
      setLoading(true);
      const params = { page, limit: 25 };
      if (search) params.search = search;
      const data = await crmApi.listCompanies(params);
      setCompanies(Array.isArray(data) ? data : data.companies || []);
      if (data.totalPages) setTotalPages(data.totalPages);
      if (data.total) setTotalPages(Math.ceil(data.total / 25));
    } catch (e) {
      toast.error(e.message || 'Failed to load companies');
    } finally {
      setLoading(false);
    }
  }, [search, page]);

  useEffect(() => { fetchCompanies(); }, [fetchCompanies]);

  useEffect(() => {
    apiClient.get('/agents').then(r => {
      setAgents(Array.isArray(r.data) ? r.data : r.data.agents || []);
    }).catch(() => {});
  }, []);

  const resetForm = () => {
    setForm({
      name: '', domain: '', industry: '', phone: '', website: '',
      address_street: '', address_city: '', address_state: '', address_zip: '', address_country: '',
      owner_agent_id: '',
    });
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error('Company name is required');
      return;
    }
    try {
      setCreating(true);
      const payload = { ...form };
      if (!payload.owner_agent_id) payload.owner_agent_id = agent?.id;
      // Strip empty optional fields
      Object.keys(payload).forEach(k => {
        if (!payload[k] && k !== 'name' && k !== 'owner_agent_id') delete payload[k];
      });
      const created = await crmApi.createCompany(payload);
      toast.success('Company created');
      setShowCreate(false);
      resetForm();
      if (created?.id) {
        navigate(`/crm/companies/${created.id}`);
      } else {
        fetchCompanies();
      }
    } catch (e) {
      toast.error(e.message || 'Failed to create company');
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100">Companies</h1>
        <button onClick={() => setShowCreate(true)} className="btn-primary flex items-center gap-2">
          <Plus className="w-4 h-4" />
          Add Company
        </button>
      </div>

      {/* Search */}
      <div className="mb-6">
        <div className="relative max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search companies..."
            value={search}
            onChange={e => { setSearch(e.target.value); setPage(1); }}
            className="w-full pl-10 pr-4 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 placeholder-gray-400 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
        </div>
      ) : companies.length === 0 ? (
        <div className="text-center py-20">
          <Building2 className="w-12 h-12 text-gray-300 dark:text-gray-600 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-gray-900 dark:text-gray-100 mb-1">No companies found</h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">Get started by adding your first company.</p>
        </div>
      ) : (
        <>
          <div className="overflow-x-auto bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 dark:border-gray-700">
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Name</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Domain</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Industry</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Phone</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Contacts</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Deals</th>
                  <th className="text-left px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Owner</th>
                </tr>
              </thead>
              <tbody>
                {companies.map(c => (
                  <tr
                    key={c.id}
                    onClick={() => navigate(`/crm/companies/${c.id}`)}
                    className="border-b border-gray-100 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/50 cursor-pointer transition-colors"
                  >
                    <td className="px-4 py-3 font-medium text-gray-900 dark:text-gray-100">{c.name}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.domain || '-'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.industry || '-'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.phone || '-'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.contact_count ?? c.contacts_count ?? '-'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.deal_count ?? c.deals_count ?? '-'}</td>
                    <td className="px-4 py-3 text-gray-600 dark:text-gray-400">{c.owner_name || c.owner?.name || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-sm text-gray-600 dark:text-gray-400">Page {page} of {totalPages}</span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="p-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </>
      )}

      {/* Create Modal */}
      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="fixed inset-0 bg-black/40 backdrop-blur-sm" onClick={() => { setShowCreate(false); resetForm(); }} />
          <div className="relative bg-white dark:bg-gray-800 rounded-xl shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto mx-4">
            <div className="flex items-center justify-between p-6 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">Add Company</h2>
              <button onClick={() => { setShowCreate(false); resetForm(); }} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Company Name *</label>
                <input
                  type="text" required value={form.name}
                  onChange={e => setForm(f => ({ ...f, name: e.target.value }))}
                  className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Domain</label>
                  <input
                    type="text" value={form.domain} placeholder="example.com"
                    onChange={e => setForm(f => ({ ...f, domain: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Industry</label>
                  <select
                    value={form.industry}
                    onChange={e => setForm(f => ({ ...f, industry: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="">Select industry</option>
                    {INDUSTRIES.map(i => <option key={i} value={i}>{i}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Phone</label>
                  <input
                    type="text" value={form.phone}
                    onChange={e => setForm(f => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Website</label>
                  <input
                    type="text" value={form.website} placeholder="https://..."
                    onChange={e => setForm(f => ({ ...f, website: e.target.value }))}
                    className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Address</label>
                <input
                  type="text" value={form.address_street} placeholder="Street"
                  onChange={e => setForm(f => ({ ...f, address_street: e.target.value }))}
                  className="w-full px-3 py-2 mb-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text" value={form.address_city} placeholder="City"
                    onChange={e => setForm(f => ({ ...f, address_city: e.target.value }))}
                    className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <input
                    type="text" value={form.address_state} placeholder="State"
                    onChange={e => setForm(f => ({ ...f, address_state: e.target.value }))}
                    className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                  <input
                    type="text" value={form.address_zip} placeholder="ZIP"
                    onChange={e => setForm(f => ({ ...f, address_zip: e.target.value }))}
                    className="px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  />
                </div>
                <input
                  type="text" value={form.address_country} placeholder="Country"
                  onChange={e => setForm(f => ({ ...f, address_country: e.target.value }))}
                  className="w-full mt-2 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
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
              <div className="flex justify-end gap-3 pt-2">
                <button type="button" onClick={() => { setShowCreate(false); resetForm(); }}
                  className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700">
                  Cancel
                </button>
                <button type="submit" disabled={creating}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                  {creating ? 'Creating...' : 'Create Company'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
