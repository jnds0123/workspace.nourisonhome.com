import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Search, Phone } from 'lucide-react';
import { pbxApi } from '../api/pbx';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

const defaultForm = {
  extension: '', password: '', agent_id: '', display_name: '', transport: 'udp',
  codec_prefs: 'OPUS,PCMU,PCMA', max_registrations: 1, voicemail_enabled: false,
  call_recording: 'none', caller_id_name: '', caller_id_number: '', enabled: true, notes: '',
};

export function PBXExtensionsPage() {
  const { user } = useAuth();
  const [extensions, setExtensions] = useState([]);
  const [agents, setAgents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const confirm = (msg, onOk) => setConfirmState({ msg, onOk });

  const fetchData = async () => {
    try {
      const [extData, agentData] = await Promise.all([
        pbxApi.listExtensions(),
        apiClient.get('/agents').then(r => r.data),
      ]);
      setExtensions(Array.isArray(extData) ? extData : extData.data || []);
      setAgents(Array.isArray(agentData) ? agentData : agentData.data || []);
    } catch (err) {
      toast.error('Failed to load extensions');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setForm(defaultForm); setEditItem(null); setShowModal(true); };
  const openEdit = (ext) => {
    setForm({
      extension: ext.extension || '', password: '', agent_id: ext.agent_id || '',
      display_name: ext.display_name || '', transport: ext.transport || 'udp',
      codec_prefs: ext.codec_prefs || 'OPUS,PCMU,PCMA', max_registrations: ext.max_registrations ?? 1,
      voicemail_enabled: !!ext.voicemail_enabled, call_recording: ext.call_recording || 'none',
      caller_id_name: ext.caller_id_name || '', caller_id_number: ext.caller_id_number || '',
      enabled: ext.enabled !== false, notes: ext.notes || '',
    });
    setEditItem(ext);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (!payload.password) delete payload.password;
      if (editItem) {
        await pbxApi.updateExtension(editItem.id, payload);
        toast.success('Extension updated');
      } else {
        await pbxApi.createExtension(payload);
        toast.success('Extension created');
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (ext) => {
    confirm(`Delete extension ${ext.extension} (${ext.display_name})?`, async () => {
      try {
        await pbxApi.deleteExtension(ext.id);
        toast.success('Extension deleted');
        fetchData();
      } catch (err) {
        toast.error(err.message);
      }
    });
  };

  const handleToggle = async (ext) => {
    try {
      await pbxApi.updateExtension(ext.id, { enabled: !ext.enabled });
      toast.success(`Extension ${ext.enabled ? 'disabled' : 'enabled'}`);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    }
  };

  const filtered = extensions.filter((e) => {
    const q = search.toLowerCase();
    return !q || (e.extension || '').includes(q) || (e.display_name || '').toLowerCase().includes(q);
  });

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }));

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">PBX Extensions</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage SIP extensions for the phone system.</p>
        </div>
        <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">
          <Plus className="w-4 h-4" /> New Extension
        </button>
      </div>

      <div className="relative max-w-xs">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search extensions..."
          className="w-full pl-9 pr-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 focus:ring-2 focus:ring-blue-500 focus:border-blue-500" />
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Extension #</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Display Name</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Agent</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Transport</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Recording</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No extensions found.</td></tr>
            ) : filtered.map((ext) => {
              const agent = agents.find(a => a.id === ext.agent_id);
              return (
                <tr key={ext.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                  <td className="px-4 py-3 font-mono text-gray-900 dark:text-gray-100">{ext.extension}</td>
                  <td className="px-4 py-3 text-gray-900 dark:text-gray-100">{ext.display_name || '--'}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{agent?.name || agent?.email || '--'}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300 uppercase text-xs">{ext.transport || 'udp'}</td>
                  <td className="px-4 py-3 text-gray-600 dark:text-gray-300 text-xs">{ext.call_recording || 'none'}</td>
                  <td className="px-4 py-3">
                    <button onClick={() => handleToggle(ext)}
                      className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${ext.enabled ? 'bg-blue-600' : 'bg-gray-300 dark:bg-gray-600'}`}>
                      <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${ext.enabled ? 'translate-x-4.5' : 'translate-x-0.5'}`} />
                    </button>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button onClick={() => openEdit(ext)} className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"><Edit2 className="w-4 h-4" /></button>
                    <button onClick={() => handleDelete(ext)} className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 ml-1"><Trash2 className="w-4 h-4" /></button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {editItem ? 'Edit Extension' : 'New Extension'}
              </h2>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Extension Number</label>
                  <input value={form.extension} onChange={(e) => set('extension', e.target.value)} required
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Password</label>
                  <input type="password" value={form.password} onChange={(e) => set('password', e.target.value)} placeholder={editItem ? 'Leave blank to keep' : ''}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Display Name</label>
                <input value={form.display_name} onChange={(e) => set('display_name', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Agent</label>
                <select value={form.agent_id} onChange={(e) => set('agent_id', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  <option value="">-- No agent --</option>
                  {agents.map(a => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Transport</label>
                  <select value={form.transport} onChange={(e) => set('transport', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                    <option value="udp">UDP</option>
                    <option value="tcp">TCP</option>
                    <option value="tls">TLS</option>
                    <option value="ws">WebSocket</option>
                    <option value="wss">WebSocket Secure</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Max Registrations</label>
                  <input type="number" min={1} max={10} value={form.max_registrations} onChange={(e) => set('max_registrations', parseInt(e.target.value) || 1)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Codec Preferences</label>
                <input value={form.codec_prefs} onChange={(e) => set('codec_prefs', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Caller ID Name</label>
                  <input value={form.caller_id_name} onChange={(e) => set('caller_id_name', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Caller ID Number</label>
                  <input value={form.caller_id_number} onChange={(e) => set('caller_id_number', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Call Recording</label>
                <select value={form.call_recording} onChange={(e) => set('call_recording', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  <option value="none">None</option>
                  <option value="inbound">Inbound Only</option>
                  <option value="outbound">Outbound Only</option>
                  <option value="all">All Calls</option>
                </select>
              </div>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={form.voicemail_enabled} onChange={(e) => set('voicemail_enabled', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500" />
                  Voicemail Enabled
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500" />
                  Enabled
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Notes</label>
                <textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)}
                  className="px-4 py-2 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg">Cancel</button>
                <button type="submit" disabled={saving}
                  className="px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50">
                  {saving ? 'Saving...' : editItem ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Dialog */}
      {confirmState && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white dark:bg-gray-800 rounded-lg p-6 max-w-sm mx-4">
            <p className="text-gray-900 dark:text-gray-100 mb-4">{confirmState.msg}</p>
            <div className="flex justify-end gap-2">
              <button onClick={() => setConfirmState(null)} className="px-3 py-1.5 text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-700 rounded">Cancel</button>
              <button onClick={() => { confirmState.onOk(); setConfirmState(null); }} className="px-3 py-1.5 text-sm bg-red-600 text-white rounded hover:bg-red-700">Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
