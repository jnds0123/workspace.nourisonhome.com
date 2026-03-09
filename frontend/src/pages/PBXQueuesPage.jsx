import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Search, Headphones } from 'lucide-react';
import { pbxApi } from '../api/pbx';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

const STRATEGIES = ['ring-all', 'longest-idle-agent', 'round-robin', 'top-down', 'agent-with-least-talk-time', 'agent-with-fewest-calls', 'sequentially-by-agent-order', 'random'];

const defaultForm = {
  name: '', extension: '', strategy: 'ring-all', moh_sound: '', announce_sound: '',
  announce_frequency: 30, max_wait_time: 300, max_wait_callers: 10, record_calls: false,
  enabled: true, description: '', members: [],
};

export function PBXQueuesPage() {
  const { user } = useAuth();
  const [queues, setQueues] = useState([]);
  const [extensions, setExtensions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const confirm = (msg, onOk) => setConfirmState({ msg, onOk });

  const fetchData = async () => {
    try {
      const [qData, extData] = await Promise.all([
        pbxApi.listQueues(),
        pbxApi.listExtensions(),
      ]);
      setQueues(Array.isArray(qData) ? qData : qData.data || []);
      setExtensions(Array.isArray(extData) ? extData : extData.data || []);
    } catch (err) {
      toast.error('Failed to load queues');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setForm(defaultForm); setEditItem(null); setShowModal(true); };
  const openEdit = (q) => {
    setForm({
      name: q.name || '', extension: q.extension || '', strategy: q.strategy || 'ring-all',
      moh_sound: q.moh_sound || '', announce_sound: q.announce_sound || '',
      announce_frequency: q.announce_frequency ?? 30, max_wait_time: q.max_wait_time ?? 300,
      max_wait_callers: q.max_wait_callers ?? 10, record_calls: !!q.record_calls,
      enabled: q.enabled !== false, description: q.description || '',
      members: (q.members || []).map(m => ({ extension_id: m.extension_id, tier_level: m.tier_level ?? 1, tier_position: m.tier_position ?? 1 })),
    });
    setEditItem(q);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editItem) {
        await pbxApi.updateQueue(editItem.id, form);
        toast.success('Queue updated');
      } else {
        await pbxApi.createQueue(form);
        toast.success('Queue created');
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (q) => {
    confirm(`Delete queue "${q.name}"?`, async () => {
      try {
        await pbxApi.deleteQueue(q.id);
        toast.success('Queue deleted');
        fetchData();
      } catch (err) {
        toast.error(err.message);
      }
    });
  };

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const addMember = () => {
    setForm(p => ({ ...p, members: [...p.members, { extension_id: '', tier_level: 1, tier_position: p.members.length + 1 }] }));
  };
  const removeMember = (idx) => {
    setForm(p => ({ ...p, members: p.members.filter((_, i) => i !== idx) }));
  };
  const updateMember = (idx, key, val) => {
    setForm(p => ({ ...p, members: p.members.map((m, i) => i === idx ? { ...m, [key]: val } : m) }));
  };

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
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Call Queues</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Manage ACD queues for inbound call distribution.</p>
        </div>
        <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">
          <Plus className="w-4 h-4" /> New Queue
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Queue Name</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Extension</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Strategy</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Agents</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Max Wait</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Recording</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {queues.length === 0 ? (
              <tr><td colSpan={8} className="px-4 py-8 text-center text-gray-400">No call queues configured.</td></tr>
            ) : queues.map((q) => (
              <tr key={q.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                <td className="px-4 py-3 text-gray-900 dark:text-gray-100 font-medium">{q.name}</td>
                <td className="px-4 py-3 font-mono text-gray-600 dark:text-gray-300">{q.extension || '--'}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300 text-xs">{q.strategy || 'ring-all'}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{q.members?.length ?? q.agent_count ?? 0}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{q.max_wait_time ? `${q.max_wait_time}s` : '--'}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300 text-xs">{q.record_calls ? 'Yes' : 'No'}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${q.enabled !== false ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
                    {q.enabled !== false ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(q)} className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(q)} className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 ml-1"><Trash2 className="w-4 h-4" /></button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Create/Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-white dark:bg-gray-800 rounded-lg shadow-xl w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="px-6 py-4 border-b border-gray-200 dark:border-gray-700">
              <h2 className="text-lg font-semibold text-gray-900 dark:text-gray-100">
                {editItem ? 'Edit Queue' : 'New Queue'}
              </h2>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Queue Name</label>
                  <input value={form.name} onChange={(e) => set('name', e.target.value)} required
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Extension</label>
                  <input value={form.extension} onChange={(e) => set('extension', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Strategy</label>
                <select value={form.strategy} onChange={(e) => set('strategy', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                  {STRATEGIES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">MOH Sound</label>
                  <input value={form.moh_sound} onChange={(e) => set('moh_sound', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Announce Sound</label>
                  <input value={form.announce_sound} onChange={(e) => set('announce_sound', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Announce Freq (s)</label>
                  <input type="number" value={form.announce_frequency} onChange={(e) => set('announce_frequency', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Max Wait (s)</label>
                  <input type="number" value={form.max_wait_time} onChange={(e) => set('max_wait_time', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Max Callers</label>
                  <input type="number" value={form.max_wait_callers} onChange={(e) => set('max_wait_callers', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div className="flex items-center gap-6">
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={form.record_calls} onChange={(e) => set('record_calls', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500" />
                  Record Calls
                </label>
                <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                  <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)}
                    className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500" />
                  Enabled
                </label>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Description</label>
                <textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>

              {/* Agent Assignment */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Queue Members</label>
                  <button type="button" onClick={addMember}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline">+ Add Member</button>
                </div>
                {form.members.length === 0 && <p className="text-xs text-gray-400">No members assigned.</p>}
                <div className="space-y-2">
                  {form.members.map((m, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <select value={m.extension_id} onChange={(e) => updateMember(idx, 'extension_id', e.target.value)}
                        className="flex-1 px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                        <option value="">-- Select Extension --</option>
                        {extensions.map(ext => <option key={ext.id} value={ext.id}>{ext.extension} - {ext.display_name || 'N/A'}</option>)}
                      </select>
                      <input type="number" min={1} max={10} value={m.tier_level} onChange={(e) => updateMember(idx, 'tier_level', parseInt(e.target.value) || 1)}
                        className="w-16 px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" title="Tier Level" />
                      <input type="number" min={1} max={100} value={m.tier_position} onChange={(e) => updateMember(idx, 'tier_position', parseInt(e.target.value) || 1)}
                        className="w-16 px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" title="Tier Position" />
                      <button type="button" onClick={() => removeMember(idx)} className="p-1 text-red-500 hover:text-red-700"><Trash2 className="w-3.5 h-3.5" /></button>
                    </div>
                  ))}
                </div>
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
