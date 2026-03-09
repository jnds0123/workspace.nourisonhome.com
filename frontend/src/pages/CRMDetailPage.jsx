import { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import {
  ArrowLeft, Loader2, Save, X, Plus, Trash2, Phone, Mail, Building2, User,
  Calendar, Clock, Tag, Edit3, MessageSquare, ExternalLink, DollarSign,
  Briefcase, Globe, MapPin, Linkedin, Twitter, Hash, CheckCircle2
} from 'lucide-react';
import toast from 'react-hot-toast';
import { crmApi } from '../api/crm';
import { apiClient } from '../api/client';
import { useAuth } from '../auth/AuthProvider';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';

const LIFECYCLE_STAGES = ['subscriber', 'lead', 'mql', 'sql', 'opportunity', 'customer', 'evangelist', 'other'];
const LEAD_STATUSES = ['new', 'open', 'in_progress', 'open_deal', 'unqualified', 'attempted_to_contact', 'connected', 'bad_timing'];
const ACTIVITY_TYPES = [
  { value: 'call', label: 'Call', icon: Phone },
  { value: 'email', label: 'Email', icon: Mail },
  { value: 'meeting', label: 'Meeting', icon: Calendar },
  { value: 'task', label: 'Task', icon: CheckCircle2 },
];
const DEAL_PRIORITIES = ['low', 'medium', 'high', 'urgent'];

const STAGE_BADGE = {
  subscriber: 'bg-gray-100 text-gray-700 dark:bg-gray-700 dark:text-gray-300',
  lead: 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400',
  mql: 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400',
  sql: 'bg-orange-100 text-orange-700 dark:bg-orange-900/30 dark:text-orange-400',
  opportunity: 'bg-yellow-100 text-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-400',
  customer: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400',
  evangelist: 'bg-pink-100 text-pink-700 dark:bg-pink-900/30 dark:text-pink-400',
  other: 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400',
};

function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString();
}

function formatDateTime(d) {
  if (!d) return '-';
  return new Date(d).toLocaleString();
}

function formatCurrency(amount) {
  if (amount == null) return '-';
  return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount);
}

function getInitials(name) {
  if (!name) return '?';
  return name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2);
}

// Inline editable field component
function InlineField({ label, value, onSave, type = 'text', options, icon: Icon }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value ?? '');

  useEffect(() => { setDraft(value ?? ''); }, [value]);

  const handleSave = () => {
    if (draft !== (value ?? '')) onSave(draft);
    setEditing(false);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter') handleSave();
    if (e.key === 'Escape') { setDraft(value ?? ''); setEditing(false); }
  };

  return (
    <div className="flex items-start gap-3 py-2 group">
      {Icon && <Icon className="w-4 h-4 text-gray-400 mt-0.5 flex-shrink-0" />}
      <div className="flex-1 min-w-0">
        <label className="block text-xs font-medium text-gray-500 dark:text-gray-400 mb-0.5">{label}</label>
        {editing ? (
          <div className="flex items-center gap-1">
            {options ? (
              <select
                value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={handleSave}
                autoFocus
                className="flex-1 px-2 py-1 text-sm border border-blue-400 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500"
              >
                <option value="">--</option>
                {options.map(o => (
                  <option key={typeof o === 'string' ? o : o.value} value={typeof o === 'string' ? o : o.value}>
                    {typeof o === 'string' ? o : o.label}
                  </option>
                ))}
              </select>
            ) : type === 'date' ? (
              <input
                type="date" value={draft ? draft.slice(0, 10) : ''}
                onChange={e => setDraft(e.target.value)}
                onBlur={handleSave}
                onKeyDown={handleKeyDown}
                autoFocus
                className="flex-1 px-2 py-1 text-sm border border-blue-400 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500"
              />
            ) : type === 'number' ? (
              <input
                type="number" step="0.01" value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={handleSave}
                onKeyDown={handleKeyDown}
                autoFocus
                className="flex-1 px-2 py-1 text-sm border border-blue-400 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500"
              />
            ) : (
              <input
                type="text" value={draft}
                onChange={e => setDraft(e.target.value)}
                onBlur={handleSave}
                onKeyDown={handleKeyDown}
                autoFocus
                className="flex-1 px-2 py-1 text-sm border border-blue-400 rounded bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 focus:ring-1 focus:ring-blue-500"
              />
            )}
          </div>
        ) : (
          <div
            onClick={() => setEditing(true)}
            className="text-sm text-gray-900 dark:text-gray-100 cursor-pointer hover:bg-gray-100 dark:hover:bg-gray-700 rounded px-1 py-0.5 -mx-1 flex items-center gap-1 min-h-[24px]"
          >
            <span className={!value && value !== 0 ? 'text-gray-400 italic' : ''}>
              {type === 'date' ? formatDate(value) : value || 'Click to edit'}
            </span>
            <Edit3 className="w-3 h-3 text-gray-300 opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        )}
      </div>
    </div>
  );
}

export function CRMDetailPage() {
  const { type, id } = useParams();
  const navigate = useNavigate();
  const { agent } = useAuth();

  const [entity, setEntity] = useState(null);
  const [loading, setLoading] = useState(true);
  const [activities, setActivities] = useState([]);
  const [notes, setNotes] = useState([]);
  const [tags, setTags] = useState([]);
  const [allTags, setAllTags] = useState([]);
  const [agents, setAgents] = useState([]);
  const [relatedDeals, setRelatedDeals] = useState([]);
  const [relatedContacts, setRelatedContacts] = useState([]);
  const [pipelines, setPipelines] = useState([]);

  // Activity form
  const [activityForm, setActivityForm] = useState({ type: 'call', subject: '', body: '', outcome: '' });
  const [submittingActivity, setSubmittingActivity] = useState(false);

  // Note form
  const [noteText, setNoteText] = useState('');
  const [submittingNote, setSubmittingNote] = useState(false);

  // Tag add
  const [showTagAdd, setShowTagAdd] = useState(false);
  const [newTagId, setNewTagId] = useState('');

  // Delete confirm
  const [deleteConfirm, setDeleteConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);

  // Owner change
  const [changingOwner, setChangingOwner] = useState(false);

  const isContact = type === 'contacts';
  const isCompany = type === 'companies';
  const isDeal = type === 'deals';

  const fetchEntity = useCallback(async () => {
    try {
      setLoading(true);
      let data;
      if (isContact) data = await crmApi.getContact(id);
      else if (isCompany) data = await crmApi.getCompany(id);
      else if (isDeal) data = await crmApi.getDeal(id);
      else { navigate('/crm'); return; }
      setEntity(data);
      setTags(data.tags || []);
    } catch (e) {
      toast.error(e.message || 'Failed to load record');
      navigate('/crm');
    } finally {
      setLoading(false);
    }
  }, [type, id]);

  const fetchActivities = useCallback(async () => {
    try {
      const params = {};
      if (isContact) params.contact_id = id;
      else if (isCompany) params.company_id = id;
      else if (isDeal) params.deal_id = id;
      const data = await crmApi.listActivities(params);
      setActivities(Array.isArray(data) ? data : data.activities || []);
    } catch { /* ignore */ }
  }, [type, id]);

  const fetchNotes = useCallback(async () => {
    try {
      const params = {};
      if (isContact) params.contact_id = id;
      else if (isCompany) params.company_id = id;
      else if (isDeal) params.deal_id = id;
      const data = await crmApi.listNotes(params);
      setNotes(Array.isArray(data) ? data : data.notes || []);
    } catch { /* ignore */ }
  }, [type, id]);

  const fetchRelated = useCallback(async () => {
    if (isContact) {
      crmApi.listDeals({ contact_id: id, limit: 50 }).then(d => setRelatedDeals(Array.isArray(d) ? d : d.deals || [])).catch(() => {});
    } else if (isCompany) {
      crmApi.listContacts({ company_id: id, limit: 50 }).then(d => setRelatedContacts(Array.isArray(d) ? d : d.contacts || [])).catch(() => {});
      crmApi.listDeals({ company_id: id, limit: 50 }).then(d => setRelatedDeals(Array.isArray(d) ? d : d.deals || [])).catch(() => {});
    } else if (isDeal) {
      // Contact and company come with the entity
    }
  }, [type, id]);

  useEffect(() => { fetchEntity(); }, [fetchEntity]);
  useEffect(() => { fetchActivities(); }, [fetchActivities]);
  useEffect(() => { fetchNotes(); }, [fetchNotes]);
  useEffect(() => { fetchRelated(); }, [fetchRelated]);

  useEffect(() => {
    apiClient.get('/agents').then(r => setAgents(Array.isArray(r.data) ? r.data : r.data.agents || [])).catch(() => {});
    crmApi.listTags().then(d => setAllTags(Array.isArray(d) ? d : d.tags || [])).catch(() => {});
    if (isDeal) {
      crmApi.listPipelines().then(d => setPipelines(Array.isArray(d) ? d : d.pipelines || [])).catch(() => {});
    }
  }, [isDeal]);

  const handleFieldSave = async (field, value) => {
    try {
      if (isContact) await crmApi.updateContact(id, { [field]: value || null });
      else if (isCompany) await crmApi.updateCompany(id, { [field]: value || null });
      else if (isDeal) await crmApi.updateDeal(id, { [field]: value || null });
      setEntity(prev => ({ ...prev, [field]: value }));
      toast.success('Updated');
    } catch (e) {
      toast.error(e.message || 'Failed to update');
    }
  };

  const handleOwnerChange = async (newOwnerId) => {
    try {
      if (isContact) await crmApi.updateContact(id, { owner_agent_id: newOwnerId });
      else if (isCompany) await crmApi.updateCompany(id, { owner_agent_id: newOwnerId });
      else if (isDeal) await crmApi.updateDeal(id, { owner_agent_id: newOwnerId });
      fetchEntity();
      setChangingOwner(false);
      toast.success('Owner updated');
    } catch (e) {
      toast.error(e.message || 'Failed to update owner');
    }
  };

  const handleDelete = async () => {
    try {
      setDeleting(true);
      if (isContact) await crmApi.deleteContact(id);
      else if (isCompany) await crmApi.deleteCompany(id);
      else if (isDeal) await crmApi.deleteDeal(id);
      toast.success('Deleted successfully');
      navigate(`/crm/${type}`);
    } catch (e) {
      toast.error(e.message || 'Failed to delete');
    } finally {
      setDeleting(false);
      setDeleteConfirm(false);
    }
  };

  const handleAddActivity = async (e) => {
    e.preventDefault();
    if (!activityForm.subject.trim()) { toast.error('Subject is required'); return; }
    try {
      setSubmittingActivity(true);
      const payload = { ...activityForm };
      if (isContact) payload.contact_id = id;
      else if (isCompany) payload.company_id = id;
      else if (isDeal) payload.deal_id = id;
      if (!payload.body) delete payload.body;
      if (!payload.outcome) delete payload.outcome;
      await crmApi.createActivity(payload);
      toast.success('Activity added');
      setActivityForm({ type: 'call', subject: '', body: '', outcome: '' });
      fetchActivities();
    } catch (e) {
      toast.error(e.message || 'Failed to add activity');
    } finally {
      setSubmittingActivity(false);
    }
  };

  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!noteText.trim()) return;
    try {
      setSubmittingNote(true);
      const payload = { body: noteText };
      if (isContact) payload.contact_id = id;
      else if (isCompany) payload.company_id = id;
      else if (isDeal) payload.deal_id = id;
      await crmApi.createNote(payload);
      toast.success('Note added');
      setNoteText('');
      fetchNotes();
    } catch (e) {
      toast.error(e.message || 'Failed to add note');
    } finally {
      setSubmittingNote(false);
    }
  };

  const handleDeleteNote = async (noteId) => {
    try {
      await crmApi.deleteNote(noteId);
      setNotes(prev => prev.filter(n => n.id !== noteId));
      toast.success('Note deleted');
    } catch (e) {
      toast.error(e.message || 'Failed to delete note');
    }
  };

  const handleAddTag = async () => {
    if (!newTagId) return;
    try {
      if (isContact) await crmApi.addContactTag(id, newTagId);
      else if (isDeal) await crmApi.addDealTag(id, newTagId);
      fetchEntity();
      setNewTagId('');
      setShowTagAdd(false);
      toast.success('Tag added');
    } catch (e) {
      toast.error(e.message || 'Failed to add tag');
    }
  };

  const handleRemoveTag = async (tagId) => {
    try {
      if (isContact) await crmApi.removeContactTag(id, tagId);
      else if (isDeal) await crmApi.removeDealTag(id, tagId);
      setTags(prev => prev.filter(t => t.id !== tagId));
      toast.success('Tag removed');
    } catch (e) {
      toast.error(e.message || 'Failed to remove tag');
    }
  };

  // Pipeline stages for deal
  const pipelineStages = (() => {
    if (!isDeal || !entity?.pipeline_id) return [];
    const p = pipelines.find(p => String(p.id) === String(entity.pipeline_id));
    return p?.stages?.sort((a, b) => (a.position ?? 0) - (b.position ?? 0)) || [];
  })();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 text-blue-500 animate-spin" />
      </div>
    );
  }

  if (!entity) return null;

  const entityName = isContact
    ? `${entity.first_name || ''} ${entity.last_name || ''}`.trim()
    : entity.name || 'Untitled';

  const typeBadge = isContact ? 'Contact' : isCompany ? 'Company' : 'Deal';
  const typeBadgeClass = isContact
    ? 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400'
    : isCompany
      ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400'
      : 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400';

  const ownerName = entity.owner_name || entity.owner?.name || agents.find(a => a.id === entity.owner_agent_id)?.name || '-';

  return (
    <div className="p-6">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <button onClick={() => navigate(`/crm/${type}`)} className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-400">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold text-gray-900 dark:text-gray-100 truncate">{entityName}</h1>
            <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-medium ${typeBadgeClass}`}>
              {typeBadge}
            </span>
          </div>
        </div>
        <button
          onClick={() => setDeleteConfirm(true)}
          className="p-2 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20"
          title="Delete"
        >
          <Trash2 className="w-5 h-5" />
        </button>
      </div>

      <div className="flex flex-col lg:flex-row gap-6">
        {/* Left Panel - 2/3 */}
        <div className="flex-1 lg:w-2/3 space-y-6">
          {/* Editable Fields */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Details</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
              {isContact && (
                <>
                  <InlineField label="First Name" value={entity.first_name} onSave={v => handleFieldSave('first_name', v)} icon={User} />
                  <InlineField label="Last Name" value={entity.last_name} onSave={v => handleFieldSave('last_name', v)} icon={User} />
                  <InlineField label="Email" value={entity.email} onSave={v => handleFieldSave('email', v)} icon={Mail} />
                  <InlineField label="Phone" value={entity.phone} onSave={v => handleFieldSave('phone', v)} icon={Phone} />
                  <InlineField label="Mobile" value={entity.mobile} onSave={v => handleFieldSave('mobile', v)} icon={Phone} />
                  <InlineField label="Job Title" value={entity.job_title} onSave={v => handleFieldSave('job_title', v)} icon={Briefcase} />
                  <InlineField label="Lifecycle Stage" value={entity.lifecycle_stage} onSave={v => handleFieldSave('lifecycle_stage', v)} options={LIFECYCLE_STAGES} icon={Hash} />
                  <InlineField label="Lead Status" value={entity.lead_status} onSave={v => handleFieldSave('lead_status', v)} options={LEAD_STATUSES} icon={Hash} />
                  <InlineField label="Source" value={entity.source} onSave={v => handleFieldSave('source', v)} icon={Globe} />
                  <InlineField label="LinkedIn" value={entity.linkedin} onSave={v => handleFieldSave('linkedin', v)} icon={Linkedin} />
                  <InlineField label="Twitter" value={entity.twitter} onSave={v => handleFieldSave('twitter', v)} icon={Twitter} />
                  <InlineField label="Address" value={entity.address} onSave={v => handleFieldSave('address', v)} icon={MapPin} />
                </>
              )}
              {isCompany && (
                <>
                  <InlineField label="Name" value={entity.name} onSave={v => handleFieldSave('name', v)} icon={Building2} />
                  <InlineField label="Domain" value={entity.domain} onSave={v => handleFieldSave('domain', v)} icon={Globe} />
                  <InlineField label="Industry" value={entity.industry} onSave={v => handleFieldSave('industry', v)} icon={Briefcase} />
                  <InlineField label="Phone" value={entity.phone} onSave={v => handleFieldSave('phone', v)} icon={Phone} />
                  <InlineField label="Website" value={entity.website} onSave={v => handleFieldSave('website', v)} icon={Globe} />
                  <InlineField label="Employee Count" value={entity.employee_count} onSave={v => handleFieldSave('employee_count', v)} type="number" icon={User} />
                  <InlineField label="Annual Revenue" value={entity.annual_revenue} onSave={v => handleFieldSave('annual_revenue', v)} type="number" icon={DollarSign} />
                  <InlineField label="Address" value={entity.address} onSave={v => handleFieldSave('address', v)} icon={MapPin} />
                </>
              )}
              {isDeal && (
                <>
                  <InlineField label="Deal Name" value={entity.name} onSave={v => handleFieldSave('name', v)} icon={DollarSign} />
                  <InlineField label="Amount" value={entity.amount} onSave={v => handleFieldSave('amount', v)} type="number" icon={DollarSign} />
                  <InlineField label="Pipeline" value={entity.pipeline_id} onSave={v => handleFieldSave('pipeline_id', v)} options={pipelines.map(p => ({ value: String(p.id), label: p.name }))} icon={Hash} />
                  <InlineField label="Stage" value={entity.stage_id} onSave={v => handleFieldSave('stage_id', v)} options={pipelineStages.map(s => ({ value: String(s.id), label: s.name }))} icon={Hash} />
                  <InlineField label="Close Date" value={entity.close_date} onSave={v => handleFieldSave('close_date', v)} type="date" icon={Calendar} />
                  <InlineField label="Priority" value={entity.priority} onSave={v => handleFieldSave('priority', v)} options={DEAL_PRIORITIES} icon={Hash} />
                  <InlineField label="Lost Reason" value={entity.lost_reason} onSave={v => handleFieldSave('lost_reason', v)} icon={MessageSquare} />
                </>
              )}
            </div>
          </div>

          {/* Activity Form */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Log Activity</h2>
            <form onSubmit={handleAddActivity} className="space-y-3">
              <div className="flex gap-2">
                {ACTIVITY_TYPES.map(at => {
                  const Icon = at.icon;
                  return (
                    <button
                      key={at.value} type="button"
                      onClick={() => setActivityForm(f => ({ ...f, type: at.value }))}
                      className={`flex items-center gap-1.5 px-3 py-1.5 text-sm rounded-lg border transition-colors ${
                        activityForm.type === at.value
                          ? 'border-blue-500 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400'
                          : 'border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {at.label}
                    </button>
                  );
                })}
              </div>
              <input
                type="text" placeholder="Subject" value={activityForm.subject}
                onChange={e => setActivityForm(f => ({ ...f, subject: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
              <textarea
                placeholder="Details (optional)" value={activityForm.body} rows={2}
                onChange={e => setActivityForm(f => ({ ...f, body: e.target.value }))}
                className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
              <div className="flex items-center gap-3">
                <input
                  type="text" placeholder="Outcome (optional)" value={activityForm.outcome}
                  onChange={e => setActivityForm(f => ({ ...f, outcome: e.target.value }))}
                  className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                />
                <button type="submit" disabled={submittingActivity}
                  className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                  {submittingActivity ? 'Saving...' : 'Log'}
                </button>
              </div>
            </form>
          </div>

          {/* Activities Timeline */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Activity Timeline</h2>
            {activities.length === 0 ? (
              <p className="text-sm text-gray-400 dark:text-gray-500 py-4 text-center">No activities yet.</p>
            ) : (
              <div className="space-y-4">
                {activities.map(act => {
                  const atDef = ACTIVITY_TYPES.find(a => a.value === act.type) || ACTIVITY_TYPES[0];
                  const Icon = atDef.icon;
                  return (
                    <div key={act.id} className="flex gap-3">
                      <div className="flex-shrink-0 w-8 h-8 rounded-full bg-gray-100 dark:bg-gray-700 flex items-center justify-center">
                        <Icon className="w-4 h-4 text-gray-500 dark:text-gray-400" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-baseline gap-2">
                          <span className="text-sm font-medium text-gray-900 dark:text-gray-100">{act.subject}</span>
                          <span className="text-xs text-gray-400 capitalize">{act.type}</span>
                        </div>
                        {act.body && <p className="text-sm text-gray-600 dark:text-gray-400 mt-0.5">{act.body}</p>}
                        {act.outcome && <p className="text-xs text-gray-500 dark:text-gray-400 mt-0.5">Outcome: {act.outcome}</p>}
                        <p className="text-xs text-gray-400 mt-1">{formatDateTime(act.created_at)}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Notes */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Notes</h2>
            <form onSubmit={handleAddNote} className="flex gap-2 mb-4">
              <textarea
                placeholder="Add a note..." value={noteText} rows={2}
                onChange={e => setNoteText(e.target.value)}
                className="flex-1 px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100 text-sm focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              />
              <button type="submit" disabled={submittingNote || !noteText.trim()}
                className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 self-end">
                {submittingNote ? '...' : 'Add'}
              </button>
            </form>
            {notes.length === 0 ? (
              <p className="text-sm text-gray-400 dark:text-gray-500 py-2 text-center">No notes yet.</p>
            ) : (
              <div className="space-y-3">
                {notes.map(note => (
                  <div key={note.id} className="flex gap-3 group">
                    <div className="flex-1 bg-gray-50 dark:bg-gray-700/50 rounded-lg p-3">
                      <p className="text-sm text-gray-900 dark:text-gray-100 whitespace-pre-wrap">{note.body}</p>
                      <div className="flex items-center gap-2 mt-2">
                        <span className="text-xs text-gray-400">{note.author_name || 'Agent'}</span>
                        <span className="text-xs text-gray-400">{formatDateTime(note.created_at)}</span>
                      </div>
                    </div>
                    <button
                      onClick={() => handleDeleteNote(note.id)}
                      className="p-1 text-gray-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-opacity self-start"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Panel - 1/3 */}
        <div className="lg:w-1/3 space-y-6">
          {/* Owner */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Owner</h2>
            {changingOwner ? (
              <div className="space-y-2">
                <select
                  onChange={e => { if (e.target.value) handleOwnerChange(e.target.value); }}
                  className="w-full px-3 py-2 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  defaultValue=""
                >
                  <option value="">Select owner...</option>
                  {agents.map(a => <option key={a.id} value={a.id}>{a.name || a.email}</option>)}
                </select>
                <button onClick={() => setChangingOwner(false)} className="text-xs text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">Cancel</button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-xs font-medium text-blue-700 dark:text-blue-400">
                  {getInitials(ownerName)}
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{ownerName}</p>
                </div>
                <button onClick={() => setChangingOwner(true)} className="text-xs text-blue-600 hover:text-blue-700 dark:text-blue-400">
                  Change
                </button>
              </div>
            )}
          </div>

          {/* Tags (contacts and deals) */}
          {(isContact || isDeal) && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 uppercase tracking-wider">Tags</h2>
                <button onClick={() => setShowTagAdd(!showTagAdd)} className="text-blue-600 hover:text-blue-700 dark:text-blue-400">
                  <Plus className="w-4 h-4" />
                </button>
              </div>
              {showTagAdd && (
                <div className="flex gap-2 mb-3">
                  <select
                    value={newTagId} onChange={e => setNewTagId(e.target.value)}
                    className="flex-1 px-2 py-1.5 text-sm border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-700 text-gray-900 dark:text-gray-100"
                  >
                    <option value="">Select tag...</option>
                    {allTags.filter(t => !tags.find(et => et.id === t.id)).map(t => (
                      <option key={t.id} value={t.id}>{t.name}</option>
                    ))}
                  </select>
                  <button onClick={handleAddTag} disabled={!newTagId}
                    className="px-3 py-1.5 text-sm rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50">
                    Add
                  </button>
                </div>
              )}
              {tags.length === 0 ? (
                <p className="text-xs text-gray-400 dark:text-gray-500">No tags</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {tags.map(tag => (
                    <span key={tag.id} className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-300">
                      <Tag className="w-3 h-3" />
                      {tag.name}
                      <button onClick={() => handleRemoveTag(tag.id)} className="hover:text-red-500">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Related: Contact -> Deals, Company card */}
          {isContact && (
            <>
              {entity.company_name || entity.company ? (
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Company</h2>
                  <Link
                    to={`/crm/companies/${entity.company_id || entity.company?.id}`}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <Building2 className="w-5 h-5 text-gray-400" />
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                      {entity.company_name || entity.company?.name}
                    </span>
                    <ExternalLink className="w-3 h-3 text-gray-400 ml-auto" />
                  </Link>
                </div>
              ) : null}
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Deals</h2>
                {relatedDeals.length === 0 ? (
                  <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-2">No deals</p>
                ) : (
                  <div className="space-y-2">
                    {relatedDeals.map(d => (
                      <Link key={d.id} to={`/crm/deals/${d.id}`}
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                        <span className="text-sm text-gray-900 dark:text-gray-100 font-medium truncate">{d.name}</span>
                        <span className="text-sm text-blue-600 dark:text-blue-400 font-medium ml-2">{formatCurrency(d.amount)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Related: Company -> Contacts, Deals */}
          {isCompany && (
            <>
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Contacts</h2>
                {relatedContacts.length === 0 ? (
                  <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-2">No contacts</p>
                ) : (
                  <div className="space-y-2">
                    {relatedContacts.map(c => (
                      <Link key={c.id} to={`/crm/contacts/${c.id}`}
                        className="flex items-center gap-3 p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                        <div className="w-7 h-7 rounded-full bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center text-xs font-medium text-blue-700 dark:text-blue-400">
                          {getInitials(`${c.first_name} ${c.last_name}`)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-gray-900 dark:text-gray-100 truncate">{c.first_name} {c.last_name}</p>
                          <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{c.email || c.job_title || ''}</p>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
              <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Deals</h2>
                {relatedDeals.length === 0 ? (
                  <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-2">No deals</p>
                ) : (
                  <div className="space-y-2">
                    {relatedDeals.map(d => (
                      <Link key={d.id} to={`/crm/deals/${d.id}`}
                        className="flex items-center justify-between p-2 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50">
                        <span className="text-sm text-gray-900 dark:text-gray-100 font-medium truncate">{d.name}</span>
                        <span className="text-sm text-blue-600 dark:text-blue-400 font-medium ml-2">{formatCurrency(d.amount)}</span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}

          {/* Related: Deal -> Contact card, Company card */}
          {isDeal && (
            <>
              {(entity.contact_name || entity.contact) && (
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Contact</h2>
                  <Link
                    to={`/crm/contacts/${entity.contact_id || entity.contact?.id}`}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <User className="w-5 h-5 text-gray-400" />
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                      {entity.contact_name || `${entity.contact?.first_name || ''} ${entity.contact?.last_name || ''}`.trim()}
                    </span>
                    <ExternalLink className="w-3 h-3 text-gray-400 ml-auto" />
                  </Link>
                </div>
              )}
              {(entity.company_name || entity.company) && (
                <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                  <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Company</h2>
                  <Link
                    to={`/crm/companies/${entity.company_id || entity.company?.id}`}
                    className="flex items-center gap-3 p-3 rounded-lg hover:bg-gray-50 dark:hover:bg-gray-700/50 transition-colors"
                  >
                    <Building2 className="w-5 h-5 text-gray-400" />
                    <span className="text-sm font-medium text-blue-600 dark:text-blue-400">
                      {entity.company_name || entity.company?.name}
                    </span>
                    <ExternalLink className="w-3 h-3 text-gray-400 ml-auto" />
                  </Link>
                </div>
              )}
            </>
          )}

          {/* Timestamps */}
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 p-5">
            <h2 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3 uppercase tracking-wider">Info</h2>
            <div className="space-y-2 text-sm">
              <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                <Clock className="w-4 h-4" />
                <span>Created: {formatDateTime(entity.created_at)}</span>
              </div>
              <div className="flex items-center gap-2 text-gray-500 dark:text-gray-400">
                <Clock className="w-4 h-4" />
                <span>Updated: {formatDateTime(entity.updated_at)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Delete Confirm */}
      <ConfirmDialog
        isOpen={deleteConfirm}
        onClose={() => setDeleteConfirm(false)}
        onConfirm={handleDelete}
        title={`Delete ${typeBadge}`}
        message={`Are you sure you want to delete "${entityName}"? This action cannot be undone.`}
        confirmLabel="Delete"
        variant="danger"
        loading={deleting}
      />
    </div>
  );
}
