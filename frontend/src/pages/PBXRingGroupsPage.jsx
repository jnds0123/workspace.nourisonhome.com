import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Users } from 'lucide-react';
import { pbxApi } from '../api/pbx';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

const STRATEGIES = ['simultaneous', 'sequence', 'enterprise', 'rollover', 'random'];

const defaultForm = {
  name: '', extension: '', strategy: 'simultaneous', ring_timeout: 30,
  caller_id_name: '', caller_id_number: '', timeout_destination_type: 'voicemail',
  timeout_destination: '', enabled: true, members: [],
};

export function PBXRingGroupsPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState([]);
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
      const [gData, extData] = await Promise.all([
        pbxApi.listRingGroups(),
        pbxApi.listExtensions(),
      ]);
      setGroups(Array.isArray(gData) ? gData : gData.data || []);
      setExtensions(Array.isArray(extData) ? extData : extData.data || []);
    } catch (err) {
      toast.error('Failed to load ring groups');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setForm(defaultForm); setEditItem(null); setShowModal(true); };
  const openEdit = (g) => {
    setForm({
      name: g.name || '', extension: g.extension || '', strategy: g.strategy || 'simultaneous',
      ring_timeout: g.ring_timeout ?? 30, caller_id_name: g.caller_id_name || '',
      caller_id_number: g.caller_id_number || '', timeout_destination_type: g.timeout_destination_type || 'voicemail',
      timeout_destination: g.timeout_destination || '', enabled: g.enabled !== false,
      members: (g.members || []).map(m => ({ extension_id: m.extension_id, delay_secs: m.delay_secs ?? 0 })),
    });
    setEditItem(g);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editItem) {
        await pbxApi.updateRingGroup(editItem.id, form);
        toast.success('Ring group updated');
      } else {
        await pbxApi.createRingGroup(form);
        toast.success('Ring group created');
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (g) => {
    confirm(`Delete ring group "${g.name}"?`, async () => {
      try {
        await pbxApi.deleteRingGroup(g.id);
        toast.success('Ring group deleted');
        fetchData();
      } catch (err) {
        toast.error(err.message);
      }
    });
  };

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const addMember = () => {
    setForm(p => ({ ...p, members: [...p.members, { extension_id: '', delay_secs: 0 }] }));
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
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Ring Groups</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Configure ring groups to ring multiple extensions simultaneously or in sequence.</p>
        </div>
        <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">
          <Plus className="w-4 h-4" /> New Ring Group
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Name</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Extension</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Strategy</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Members</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Timeout</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {groups.length === 0 ? (
              <tr><td colSpan={7} className="px-4 py-8 text-center text-gray-400">No ring groups configured.</td></tr>
            ) : groups.map((g) => (
              <tr key={g.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                <td className="px-4 py-3 text-gray-900 dark:text-gray-100 font-medium">{g.name}</td>
                <td className="px-4 py-3 font-mono text-gray-600 dark:text-gray-300">{g.extension || '--'}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300 text-xs capitalize">{g.strategy || 'simultaneous'}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{g.members?.length ?? g.member_count ?? 0}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{g.ring_timeout ? `${g.ring_timeout}s` : '--'}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${g.enabled !== false ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
                    {g.enabled !== false ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(g)} className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(g)} className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 ml-1"><Trash2 className="w-4 h-4" /></button>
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
                {editItem ? 'Edit Ring Group' : 'New Ring Group'}
              </h2>
            </div>
            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Name</label>
                  <input value={form.name} onChange={(e) => set('name', e.target.value)} required
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Extension</label>
                  <input value={form.extension} onChange={(e) => set('extension', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Strategy</label>
                  <select value={form.strategy} onChange={(e) => set('strategy', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                    {STRATEGIES.map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Ring Timeout (s)</label>
                  <input type="number" value={form.ring_timeout} onChange={(e) => set('ring_timeout', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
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
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Timeout Destination Type</label>
                  <select value={form.timeout_destination_type} onChange={(e) => set('timeout_destination_type', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                    <option value="voicemail">Voicemail</option>
                    <option value="extension">Extension</option>
                    <option value="ivr">IVR Menu</option>
                    <option value="queue">Queue</option>
                    <option value="hangup">Hangup</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Timeout Destination</label>
                  <input value={form.timeout_destination} onChange={(e) => set('timeout_destination', e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)}
                  className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500" />
                Enabled
              </label>

              {/* Member Assignment */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Members</label>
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
                      <div className="flex items-center gap-1">
                        <label className="text-xs text-gray-500 dark:text-gray-400">Delay:</label>
                        <input type="number" min={0} max={120} value={m.delay_secs} onChange={(e) => updateMember(idx, 'delay_secs', parseInt(e.target.value) || 0)}
                          className="w-16 px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                        <span className="text-xs text-gray-400">s</span>
                      </div>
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
