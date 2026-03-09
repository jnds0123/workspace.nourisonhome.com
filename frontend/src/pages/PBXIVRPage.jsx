import { useState, useEffect } from 'react';
import { Plus, Edit2, Trash2, Menu } from 'lucide-react';
import { pbxApi } from '../api/pbx';
import { useAuth } from '../auth/AuthProvider';
import toast from 'react-hot-toast';

const ACTION_TYPES = ['extension', 'queue', 'ring_group', 'ivr', 'voicemail', 'external', 'hangup', 'repeat'];

const defaultForm = {
  name: '', extension: '', greet_long: '', greet_short: '', timeout: 5,
  inter_digit_timeout: 2, max_failures: 3, max_timeouts: 3, enabled: true, options: [],
};

const defaultOption = { digits: '', action_type: 'extension', destination: '', label: '' };

export function PBXIVRPage() {
  const { user } = useAuth();
  const [menus, setMenus] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);
  const [saving, setSaving] = useState(false);
  const [confirmState, setConfirmState] = useState(null);
  const confirm = (msg, onOk) => setConfirmState({ msg, onOk });

  const fetchData = async () => {
    try {
      const data = await pbxApi.listIVRMenus();
      setMenus(Array.isArray(data) ? data : data.data || []);
    } catch (err) {
      toast.error('Failed to load IVR menus');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  const openCreate = () => { setForm(defaultForm); setEditItem(null); setShowModal(true); };
  const openEdit = (m) => {
    setForm({
      name: m.name || '', extension: m.extension || '', greet_long: m.greet_long || '',
      greet_short: m.greet_short || '', timeout: m.timeout ?? 5,
      inter_digit_timeout: m.inter_digit_timeout ?? 2, max_failures: m.max_failures ?? 3,
      max_timeouts: m.max_timeouts ?? 3, enabled: m.enabled !== false,
      options: (m.options || []).map(o => ({ digits: o.digits || '', action_type: o.action_type || 'extension', destination: o.destination || '', label: o.label || '' })),
    });
    setEditItem(m);
    setShowModal(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (editItem) {
        await pbxApi.updateIVRMenu(editItem.id, form);
        toast.success('IVR menu updated');
      } else {
        await pbxApi.createIVRMenu(form);
        toast.success('IVR menu created');
      }
      setShowModal(false);
      fetchData();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = (m) => {
    confirm(`Delete IVR menu "${m.name}"?`, async () => {
      try {
        await pbxApi.deleteIVRMenu(m.id);
        toast.success('IVR menu deleted');
        fetchData();
      } catch (err) {
        toast.error(err.message);
      }
    });
  };

  const set = (key, val) => setForm(p => ({ ...p, [key]: val }));

  const addOption = () => {
    setForm(p => ({ ...p, options: [...p.options, { ...defaultOption }] }));
  };
  const removeOption = (idx) => {
    setForm(p => ({ ...p, options: p.options.filter((_, i) => i !== idx) }));
  };
  const updateOption = (idx, key, val) => {
    setForm(p => ({ ...p, options: p.options.map((o, i) => i === idx ? { ...o, [key]: val } : o) }));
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
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">IVR Menus</h1>
          <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Configure interactive voice response menus for automated call routing.</p>
        </div>
        <button onClick={openCreate} className="inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700">
          <Plus className="w-4 h-4" /> New IVR Menu
        </button>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm border border-gray-200 dark:border-gray-700 overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 dark:border-gray-700">
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Name</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Extension</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Options</th>
              <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
              <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Actions</th>
            </tr>
          </thead>
          <tbody>
            {menus.length === 0 ? (
              <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-400">No IVR menus configured.</td></tr>
            ) : menus.map((m) => (
              <tr key={m.id} className="border-b border-gray-50 dark:border-gray-700/50 hover:bg-gray-50 dark:hover:bg-gray-700/30">
                <td className="px-4 py-3 text-gray-900 dark:text-gray-100 font-medium">{m.name}</td>
                <td className="px-4 py-3 font-mono text-gray-600 dark:text-gray-300">{m.extension || '--'}</td>
                <td className="px-4 py-3 text-gray-600 dark:text-gray-300">{m.options?.length ?? 0}</td>
                <td className="px-4 py-3">
                  <span className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${m.enabled !== false ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : 'bg-gray-100 text-gray-500 dark:bg-gray-700 dark:text-gray-400'}`}>
                    {m.enabled !== false ? 'Active' : 'Disabled'}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  <button onClick={() => openEdit(m)} className="p-1 text-gray-400 hover:text-blue-600 dark:hover:text-blue-400"><Edit2 className="w-4 h-4" /></button>
                  <button onClick={() => handleDelete(m)} className="p-1 text-gray-400 hover:text-red-600 dark:hover:text-red-400 ml-1"><Trash2 className="w-4 h-4" /></button>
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
                {editItem ? 'Edit IVR Menu' : 'New IVR Menu'}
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
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Greeting (Long)</label>
                <input value={form.greet_long} onChange={(e) => set('greet_long', e.target.value)} placeholder="Sound file path or phrase"
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Greeting (Short)</label>
                <input value={form.greet_short} onChange={(e) => set('greet_short', e.target.value)} placeholder="Short greeting for repeat callers"
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Timeout (s)</label>
                  <input type="number" value={form.timeout} onChange={(e) => set('timeout', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Inter-Digit Timeout (s)</label>
                  <input type="number" value={form.inter_digit_timeout} onChange={(e) => set('inter_digit_timeout', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Max Failures</label>
                  <input type="number" value={form.max_failures} onChange={(e) => set('max_failures', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1">Max Timeouts</label>
                  <input type="number" value={form.max_timeouts} onChange={(e) => set('max_timeouts', parseInt(e.target.value) || 0)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                </div>
              </div>
              <label className="flex items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
                <input type="checkbox" checked={form.enabled} onChange={(e) => set('enabled', e.target.checked)}
                  className="rounded border-gray-300 dark:border-gray-600 text-blue-600 focus:ring-blue-500" />
                Enabled
              </label>

              {/* IVR Options */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-sm font-medium text-gray-700 dark:text-gray-300">Menu Options</label>
                  <button type="button" onClick={addOption}
                    className="text-xs text-blue-600 dark:text-blue-400 hover:underline">+ Add Option</button>
                </div>
                {form.options.length === 0 && <p className="text-xs text-gray-400">No menu options configured.</p>}
                <div className="space-y-3">
                  {form.options.map((o, idx) => (
                    <div key={idx} className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-lg space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-medium text-gray-500 dark:text-gray-400">Option {idx + 1}</span>
                        <button type="button" onClick={() => removeOption(idx)} className="p-1 text-red-500 hover:text-red-700"><Trash2 className="w-3.5 h-3.5" /></button>
                      </div>
                      <div className="grid grid-cols-4 gap-2">
                        <div>
                          <label className="block text-xs text-gray-500 dark:text-gray-400 mb-0.5">Digits</label>
                          <input value={o.digits} onChange={(e) => updateOption(idx, 'digits', e.target.value)} placeholder="1"
                            className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                        </div>
                        <div>
                          <label className="block text-xs text-gray-500 dark:text-gray-400 mb-0.5">Action</label>
                          <select value={o.action_type} onChange={(e) => updateOption(idx, 'action_type', e.target.value)}
                            className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100">
                            {ACTION_TYPES.map(a => <option key={a} value={a}>{a.replace(/_/g, ' ')}</option>)}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-gray-500 dark:text-gray-400 mb-0.5">Destination</label>
                          <input value={o.destination} onChange={(e) => updateOption(idx, 'destination', e.target.value)}
                            className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                        </div>
                        <div>
                          <label className="block text-xs text-gray-500 dark:text-gray-400 mb-0.5">Label</label>
                          <input value={o.label} onChange={(e) => updateOption(idx, 'label', e.target.value)} placeholder="Optional"
                            className="w-full px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100" />
                        </div>
                      </div>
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
