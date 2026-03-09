import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAgents } from '../hooks/useAgents';
import { useCreateTicket } from '../hooks/useTickets';
import { useQuery } from '@tanstack/react-query';
import { adminApi } from '../api/admin';
import { ticketsApi } from '../api/tickets';
import { queryKeys } from '../utils/queryKeys';
import { ChevronLeft } from 'lucide-react';

export function NewTicketPage() {
  const navigate = useNavigate();
  const createTicket = useCreateTicket();
  const { data: agents } = useAgents();
  const { data: statuses } = useQuery({ queryKey: ['lookups', 'statuses'], queryFn: ticketsApi.getStatuses });
  const { data: urgencyLevels } = useQuery({ queryKey: ['lookups', 'urgency'], queryFn: ticketsApi.getUrgencyLevels });
  const { data: labels } = useQuery({ queryKey: ['lookups', 'labels'], queryFn: ticketsApi.getLabels });
  const { data: fields } = useQuery({ queryKey: queryKeys.admin.fields(), queryFn: adminApi.fields.list });

  const [form, setForm] = useState({
    subject: '',
    description: '',
    status_id: '',
    urgency_id: '',
    assigned_agent_id: '',
    requester_email: '',
    requester_name: '',
    label_ids: [],
    custom_fields: {},
  });

  const setField = (key, value) => setForm(f => ({ ...f, [key]: value }));
  const setCustomField = (key, value) => setForm(f => ({
    ...f, custom_fields: { ...f.custom_fields, [key]: value }
  }));

  const toggleLabel = (id) => {
    setForm(f => ({
      ...f,
      label_ids: f.label_ids.includes(id)
        ? f.label_ids.filter(l => l !== id)
        : [...f.label_ids, id],
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { ...form };
    if (!payload.status_id) delete payload.status_id;
    if (!payload.urgency_id) delete payload.urgency_id;
    if (!payload.assigned_agent_id) delete payload.assigned_agent_id;

    const ticket = await createTicket.mutateAsync(payload);
    navigate(`/tickets/${ticket.id}`);
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <button onClick={() => navigate(-1)} className="btn-ghost mb-4 -ml-1">
        <ChevronLeft className="w-4 h-4" /> Back
      </button>

      <h1 className="text-xl font-bold text-gray-900 mb-6">New Ticket</h1>

      <form onSubmit={handleSubmit} className="grid grid-cols-3 gap-6">
        {/* Main column */}
        <div className="col-span-2 space-y-4">
          {/* Requester */}
          <div className="card p-5 space-y-4">
            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300">Requester</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Name</label>
                <input
                  type="text"
                  value={form.requester_name}
                  onChange={e => setField('requester_name', e.target.value)}
                  className="input"
                />
              </div>
              <div>
                <label className="label">Email</label>
                <input
                  type="email"
                  value={form.requester_email}
                  onChange={e => setField('requester_email', e.target.value)}
                  className="input"
                />
              </div>
            </div>
          </div>

          <div className="card p-5 space-y-4">
            <div>
              <label className="label">Subject *</label>
              <input
                required
                type="text"
                value={form.subject}
                onChange={e => setField('subject', e.target.value)}
                placeholder="Brief description of the issue"
                className="input"
              />
            </div>

            <div>
              <label className="label">Description</label>
              <textarea
                rows={8}
                value={form.description}
                onChange={e => setField('description', e.target.value)}
                placeholder="Detailed description of the issue..."
                className="input resize-none"
              />
            </div>
          </div>

          {/* Custom fields */}
          {fields && fields.length > 0 && (
            <div className="card p-5 space-y-4">
              <h2 className="text-sm font-semibold text-gray-700">Additional Details</h2>
              <div className="grid grid-cols-2 gap-4">
                {fields.map(f => (
                  <div key={f.id}>
                    <label className="label">{f.name}{f.is_required && ' *'}</label>
                    {f.field_type === 'select' ? (
                      <select
                        value={form.custom_fields[f.field_key] || ''}
                        onChange={e => setCustomField(f.field_key, e.target.value)}
                        required={f.is_required}
                        className="input"
                      >
                        <option value="">Select...</option>
                        {f.options?.map(opt => <option key={opt} value={opt}>{opt}</option>)}
                      </select>
                    ) : f.field_type === 'checkbox' ? (
                      <input
                        type="checkbox"
                        checked={!!form.custom_fields[f.field_key]}
                        onChange={e => setCustomField(f.field_key, e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300 text-blue-600"
                      />
                    ) : (
                      <input
                        type={f.field_type === 'date' ? 'date' : f.field_type === 'number' ? 'number' : 'text'}
                        value={form.custom_fields[f.field_key] || ''}
                        onChange={e => setCustomField(f.field_key, e.target.value)}
                        required={f.is_required}
                        className="input"
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Sidebar column */}
        <div className="space-y-4">
          <div className="card p-5 space-y-4">
            <div>
              <label className="label">Status</label>
              <select value={form.status_id} onChange={e => setField('status_id', e.target.value)} className="input">
                <option value="">Default (Open)</option>
                {statuses?.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </div>

            <div>
              <label className="label">Urgency</label>
              <select value={form.urgency_id} onChange={e => setField('urgency_id', e.target.value)} className="input">
                <option value="">Default (Medium)</option>
                {urgencyLevels?.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
              </select>
            </div>

            <div>
              <label className="label">Assign To</label>
              <select value={form.assigned_agent_id} onChange={e => setField('assigned_agent_id', e.target.value)} className="input">
                <option value="">Unassigned</option>
                {agents?.filter(a => a.is_active).map(a => (
                  <option key={a.id} value={a.id}>{a.display_name}</option>
                ))}
              </select>
            </div>
          </div>

          {labels && labels.length > 0 && (
            <div className="card p-5">
              <label className="label mb-3">Labels</label>
              <div className="flex flex-wrap gap-2">
                {labels.map(l => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => toggleLabel(l.id)}
                    className="badge cursor-pointer transition-opacity"
                    style={{
                      backgroundColor: form.label_ids.includes(l.id) ? `${l.color}30` : '#f3f4f6',
                      color: form.label_ids.includes(l.id) ? l.color : '#6b7280',
                      border: `1px solid ${form.label_ids.includes(l.id) ? l.color : '#e5e7eb'}`,
                      fontWeight: form.label_ids.includes(l.id) ? '600' : '400',
                    }}
                  >
                    {l.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex gap-3">
            <button type="button" onClick={() => navigate(-1)} className="btn-secondary flex-1">
              Cancel
            </button>
            <button type="submit" disabled={createTicket.isPending} className="btn-primary flex-1">
              {createTicket.isPending ? 'Creating...' : 'Create Ticket'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
