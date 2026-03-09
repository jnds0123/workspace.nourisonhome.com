import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit2, Trash2, Clock } from 'lucide-react';
import { slasApi } from '../../api/slas';
import { adminApi } from '../../api/admin';
import { queryKeys } from '../../utils/queryKeys';
import { Modal } from '../../components/shared/Modal';
import { PageLoader } from '../../components/shared/LoadingSpinner';
import toast from 'react-hot-toast';

const defaultForm = {
  name: '',
  description: '',
  response_value: '',
  response_unit: 'hours',
  resolution_value: '',
  resolution_unit: 'hours',
  urgency_id: '',
  department_id: '',
};

function hoursToDisplay(hours) {
  if (!hours) return { value: '', unit: 'hours' };
  const mins = Math.round(hours * 60);
  if (mins >= 60 && mins % 60 === 0) return { value: String(mins / 60), unit: 'hours' };
  return { value: String(mins), unit: 'minutes' };
}

function displayToHours(value, unit) {
  const v = parseFloat(value);
  if (!v || v <= 0) return null;
  return unit === 'minutes' ? v / 60 : v;
}

function HoursBadge({ hours, label }) {
  if (!hours) return <span className="text-gray-300">—</span>;
  const mins = Math.round(hours * 60);
  let display;
  if (mins < 60) display = `${mins}m`;
  else if (hours < 24) display = hours % 1 === 0 ? `${hours}h` : `${mins}m`;
  else display = `${Math.round(hours / 24)}d`;
  return (
    <span className="text-sm text-gray-700 dark:text-gray-300">
      {display}
      <span className="text-xs text-gray-400 ml-1">{label}</span>
    </span>
  );
}

export function AdminSLAsPage() {
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [editItem, setEditItem] = useState(null);
  const [form, setForm] = useState(defaultForm);

  const { data: slas = [], isLoading } = useQuery({
    queryKey: queryKeys.slas.list(),
    queryFn: slasApi.list,
  });

  const { data: urgencies = [] } = useQuery({
    queryKey: queryKeys.admin.urgency(),
    queryFn: adminApi.urgency.list,
  });

  const { data: departments = [] } = useQuery({
    queryKey: queryKeys.admin.departments(),
    queryFn: adminApi.departments.list,
  });

  const createMut = useMutation({
    mutationFn: slasApi.create,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.slas.all }); toast.success('SLA created'); setShowForm(false); setForm(defaultForm); },
    onError: (e) => toast.error(e.message),
  });

  const updateMut = useMutation({
    mutationFn: ({ id, ...data }) => slasApi.update(id, data),
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.slas.all }); toast.success('SLA updated'); setEditItem(null); },
    onError: (e) => toast.error(e.message),
  });

  const deleteMut = useMutation({
    mutationFn: slasApi.delete,
    onSuccess: () => { qc.invalidateQueries({ queryKey: queryKeys.slas.all }); toast.success('SLA deleted'); },
    onError: (e) => toast.error(e.message),
  });

  const openEdit = (sla) => {
    const resp = hoursToDisplay(sla.response_time_hours);
    const resol = hoursToDisplay(sla.resolution_time_hours);
    setForm({
      name: sla.name,
      description: sla.description || '',
      response_value: resp.value,
      response_unit: resp.unit,
      resolution_value: resol.value,
      resolution_unit: resol.unit,
      urgency_id: sla.urgency_id || '',
      department_id: sla.department_id || '',
    });
    setEditItem(sla);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const data = {
      name: form.name,
      description: form.description,
      response_time_hours: displayToHours(form.response_value, form.response_unit),
      resolution_time_hours: displayToHours(form.resolution_value, form.resolution_unit),
      urgency_id: form.urgency_id || null,
      department_id: form.department_id || null,
    };
    if (editItem) updateMut.mutate({ id: editItem.id, ...data });
    else createMut.mutate(data);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">SLA Policies</h1>
          <p className="text-sm text-gray-500">Set response and resolution time targets. Matched by urgency and/or department.</p>
        </div>
        <button onClick={() => { setForm(defaultForm); setShowForm(true); }} className="btn-primary text-sm">
          <Plus className="w-4 h-4" /> New Policy
        </button>
      </div>

      <div className="card overflow-hidden">
        {isLoading ? <PageLoader /> : slas.length === 0 ? (
          <div className="p-12 text-center">
            <Clock className="w-8 h-8 text-gray-300 mx-auto mb-2" />
            <p className="text-sm text-gray-400">No SLA policies configured</p>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="table-th">Policy Name</th>
                <th className="table-th">Applies To</th>
                <th className="table-th">First Response</th>
                <th className="table-th">Resolution</th>
                <th className="table-th w-20"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 dark:divide-gray-700">
              {slas.map(sla => (
                <tr key={sla.id} className="hover:bg-gray-50 dark:hover:bg-gray-750">
                  <td className="table-td">
                    <p className="font-medium text-gray-900 dark:text-gray-100">{sla.name}</p>
                    {sla.description && <p className="text-xs text-gray-400 mt-0.5">{sla.description}</p>}
                    {!sla.is_active && <span className="badge bg-gray-100 text-gray-400 text-xs">inactive</span>}
                  </td>
                  <td className="table-td">
                    <div className="flex flex-col gap-1">
                      {sla.urgency_name && (
                        <span className="text-xs bg-orange-50 text-orange-700 px-1.5 py-0.5 rounded w-fit">
                          {sla.urgency_name}
                        </span>
                      )}
                      {sla.department_name && (
                        <span className="text-xs bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded w-fit">
                          {sla.department_name}
                        </span>
                      )}
                      {!sla.urgency_name && !sla.department_name && (
                        <span className="text-xs text-gray-400">All tickets (default)</span>
                      )}
                    </div>
                  </td>
                  <td className="table-td"><HoursBadge hours={sla.response_time_hours} /></td>
                  <td className="table-td"><HoursBadge hours={sla.resolution_time_hours} /></td>
                  <td className="table-td">
                    <div className="flex items-center gap-1">
                      <button onClick={() => openEdit(sla)} className="btn-ghost p-1.5 text-gray-400 hover:text-blue-600">
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button onClick={() => deleteMut.mutate(sla.id)} className="btn-ghost p-1.5 text-gray-400 hover:text-red-600">
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <Modal isOpen={showForm || !!editItem} onClose={() => { setShowForm(false); setEditItem(null); }} title={editItem ? 'Edit SLA Policy' : 'New SLA Policy'} size="sm">
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="label">Policy Name *</label>
            <input className="input" required value={form.name} onChange={e => setForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Critical - 1h Response" />
          </div>
          <div>
            <label className="label">Description</label>
            <input className="input" value={form.description} onChange={e => setForm(p => ({ ...p, description: e.target.value }))} />
          </div>
          <div className="space-y-3">
            <div>
              <label className="label">First Response Time</label>
              <div className="flex gap-2">
                <input type="number" step="1" min="1" className="input flex-1" value={form.response_value} onChange={e => setForm(p => ({ ...p, response_value: e.target.value }))} placeholder="e.g. 4" />
                <select className="input w-28" value={form.response_unit} onChange={e => setForm(p => ({ ...p, response_unit: e.target.value }))}>
                  <option value="hours">Hours</option>
                  <option value="minutes">Minutes</option>
                </select>
              </div>
            </div>
            <div>
              <label className="label">Resolution Time</label>
              <div className="flex gap-2">
                <input type="number" step="1" min="1" className="input flex-1" value={form.resolution_value} onChange={e => setForm(p => ({ ...p, resolution_value: e.target.value }))} placeholder="e.g. 24" />
                <select className="input w-28" value={form.resolution_unit} onChange={e => setForm(p => ({ ...p, resolution_unit: e.target.value }))}>
                  <option value="hours">Hours</option>
                  <option value="minutes">Minutes</option>
                </select>
              </div>
            </div>
          </div>
          <div>
            <label className="label">Urgency (optional — match specific urgency)</label>
            <select className="input" value={form.urgency_id} onChange={e => setForm(p => ({ ...p, urgency_id: e.target.value }))}>
              <option value="">Any urgency</option>
              {urgencies.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Department (optional — match specific department)</label>
            <select className="input" value={form.department_id} onChange={e => setForm(p => ({ ...p, department_id: e.target.value }))}>
              <option value="">Any department</option>
              {departments.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => { setShowForm(false); setEditItem(null); }} className="btn-secondary">Cancel</button>
            <button type="submit" className="btn-primary">{editItem ? 'Save' : 'Create'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
