import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, Check, AlertCircle, CheckCircle } from 'lucide-react';
import { settingsApi } from '../../api/settings';
import { callsApi } from '../../api/calls';

function FieldRow({ label, children, hint }) {
  return (
    <div>
      <label className="label">{label}</label>
      {children}
      {hint && <p className="text-xs text-gray-400 mt-1">{hint}</p>}
    </div>
  );
}

function Toggle({ checked, onChange, label }) {
  return (
    <label className="flex items-center gap-3 cursor-pointer">
      <div
        onClick={() => onChange(!checked)}
        className={`relative w-10 h-6 rounded-full transition-colors ${
          checked ? 'bg-green-500' : 'bg-red-500'
        }`}
      >
        <span
          className={`absolute top-1 w-4 h-4 bg-white rounded-full shadow transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-1'
          }`}
        />
      </div>
      <span className="text-sm text-gray-700 dark:text-gray-300">{label}</span>
    </label>
  );
}

// ─── Status dot ──────────────────────────────────────────────────────────────

function StatusDot({ status }) {
  const config = {
    connected:    { color: 'bg-green-500',  ring: 'ring-green-500/20',  label: 'Active / Connected',    text: 'text-green-600 dark:text-green-400' },
    disconnected: { color: 'bg-red-500',    ring: 'ring-red-500/20',    label: 'Active / Disconnected', text: 'text-red-600 dark:text-red-400' },
    disabled:     { color: 'bg-orange-400', ring: 'ring-orange-400/20', label: 'Disabled',               text: 'text-orange-500 dark:text-orange-400' },
  };
  const c = config[status] || config.disabled;
  return (
    <div className="flex items-center gap-2">
      <span className={`w-3 h-3 rounded-full ${c.color} ring-4 ${c.ring}`} />
      <span className={`text-sm font-medium ${c.text}`}>{c.label}</span>
    </div>
  );
}

// ─── 3CX Tab ─────────────────────────────────────────────────────────────────

function CxTab() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [copied, setCopied] = useState(false);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings', '3cx'],
    queryFn: () => settingsApi.getGroup('3cx'),
  });

  const { data: cxStatus } = useQuery({
    queryKey: ['settings', '3cx', 'status'],
    queryFn: () => settingsApi.get3cxStatus(),
    refetchInterval: 30000,
  });

  const [form, setForm] = useState(null);
  const current = form ?? settings ?? {};
  const setF = (k, v) => setForm((f) => ({ ...(f ?? settings ?? {}), [k]: v }));

  const save = useMutation({
    mutationFn: (data) => settingsApi.updateGroup('3cx', data),
    onSuccess: (data) => {
      qc.setQueryData(['settings', '3cx'], data);
      qc.invalidateQueries({ queryKey: ['settings', '3cx', 'status'] });
      setForm(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const webhookUrl = `${window.location.origin}/api/calls/webhook`;

  function handleCopy() {
    navigator.clipboard.writeText(webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  if (isLoading) return <div className="p-4 text-gray-400">Loading…</div>;

  return (
    <div className="space-y-6 max-w-lg">
      {/* Connection Status */}
      <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/30 rounded-lg border border-gray-200 dark:border-gray-700">
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Connection Status</p>
          <StatusDot status={cxStatus?.status || 'disabled'} />
        </div>
        {cxStatus?.lastActivity && (
          <div className="text-right">
            <p className="text-xs text-gray-400">Last Activity</p>
            <p className="text-sm text-gray-600 dark:text-gray-300">{new Date(cxStatus.lastActivity).toLocaleString()}</p>
          </div>
        )}
      </div>

      <FieldRow label="Webhook URL" hint="Paste this into the 3CX CRM Integration settings.">
        <div className="flex gap-2">
          <input readOnly value={webhookUrl} className="input font-mono text-xs bg-gray-50" />
          <button onClick={handleCopy} className="btn-secondary px-3" title="Copy">
            {copied ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
          </button>
        </div>
      </FieldRow>

      <FieldRow label="3CX Server URL" hint="e.g. https://pbx.yourcompany.com — used for click-to-call links">
        <input
          type="url"
          placeholder="https://pbx.yourcompany.com"
          value={current.server_url || ''}
          onChange={(e) => setF('server_url', e.target.value)}
          className="input"
        />
      </FieldRow>

      <FieldRow
        label="Webhook Secret"
        hint="Shared secret for HMAC-SHA256 signature verification. Leave blank to disable."
      >
        <input
          type="password"
          placeholder="Set a new secret…"
          value={current.webhook_secret === '••••••••' ? '' : (current.webhook_secret || '')}
          onChange={(e) => setF('webhook_secret', e.target.value)}
          className="input"
        />
      </FieldRow>

      <div className="border-t border-gray-200 dark:border-gray-700 pt-4 mt-4">
        <p className="text-xs text-gray-400 uppercase tracking-wider mb-3 font-semibold">API Configuration (XAPI)</p>
      </div>

      <FieldRow label="API Client ID" hint="Created in 3CX Admin > Integrations > API">
        <input
          placeholder="e.g. helpdesk-api"
          value={current.api_client_id || ''}
          onChange={(e) => setF('api_client_id', e.target.value)}
          className="input"
        />
      </FieldRow>

      <FieldRow label="API Client Secret" hint="Shown once when creating the API client in 3CX">
        <input
          type="password"
          placeholder="Set client secret…"
          value={current.api_client_secret === '••••••••' ? '' : (current.api_client_secret || '')}
          onChange={(e) => setF('api_client_secret', e.target.value)}
          className="input"
        />
      </FieldRow>

      <Toggle
        checked={current.enabled === 'true'}
        onChange={(v) => setF('enabled', v ? 'true' : 'false')}
        label="Enable 3CX integration"
      />

      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={() => save.mutate(form ?? {})}
          disabled={!form || save.isPending}
          className="btn-primary disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>
        <TestApiButton />
        {saved && (
          <span className="flex items-center gap-1 text-green-600 text-sm">
            <CheckCircle className="w-4 h-4" /> Saved
          </span>
        )}
        {save.isError && (
          <span className="flex items-center gap-1 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4" /> {save.error?.message}
          </span>
        )}
      </div>
    </div>
  );
}

function TestApiButton() {
  const [result, setResult] = useState(null);
  const [testing, setTesting] = useState(false);

  async function handleTest() {
    setTesting(true);
    setResult(null);
    try {
      const r = await callsApi.test3cxApi();
      setResult({ ok: true, msg: `Connected — 3CX v${r.version} (${r.fqdn})` });
    } catch (e) {
      setResult({ ok: false, msg: e?.response?.data?.message || e.message || 'Connection failed' });
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button onClick={handleTest} disabled={testing} className="btn-secondary text-sm disabled:opacity-50">
        {testing ? 'Testing…' : 'Test API'}
      </button>
      {result && (
        <span className={`text-xs flex items-center gap-1 ${result.ok ? 'text-green-600' : 'text-red-600'}`}>
          {result.ok ? <CheckCircle className="w-3.5 h-3.5" /> : <AlertCircle className="w-3.5 h-3.5" />}
          {result.msg}
        </span>
      )}
    </div>
  );
}

// ─── Customer DB Tab ──────────────────────────────────────────────────────────

function CustomerDbTab() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings', 'customer_db'],
    queryFn: () => settingsApi.getGroup('customer_db'),
  });

  const { data: dbStatus } = useQuery({
    queryKey: ['settings', 'customer_db', 'status'],
    queryFn: () => settingsApi.getCustomerDbStatus(),
    refetchInterval: 30000,
  });

  const [form, setForm] = useState(null);
  const current = form ?? settings ?? {};
  const setF = (k, v) => setForm((f) => ({ ...(f ?? settings ?? {}), [k]: v }));

  const save = useMutation({
    mutationFn: (data) => settingsApi.updateGroup('customer_db', data),
    onSuccess: (data) => {
      qc.setQueryData(['settings', 'customer_db'], data);
      qc.invalidateQueries({ queryKey: ['settings', 'customer_db', 'status'] });
      setForm(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const testMutation = useMutation({
    mutationFn: () => settingsApi.testCustomerDb(),
    onSuccess: (data) => { setTestResult(data); qc.invalidateQueries({ queryKey: ['settings', 'customer_db', 'status'] }); },
    onError: (err) => setTestResult({ ok: false, error: err.message }),
  });

  if (isLoading) return <div className="p-4 text-gray-400">Loading…</div>;

  return (
    <div className="space-y-6 max-w-lg">
      {/* Connection Status */}
      <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/30 rounded-lg border border-gray-200 dark:border-gray-700">
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Connection Status</p>
          <StatusDot status={dbStatus?.status || 'disabled'} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <FieldRow label="Host">
          <input
            type="text"
            placeholder="192.168.1.100"
            value={current.host || ''}
            onChange={(e) => setF('host', e.target.value)}
            className="input"
          />
        </FieldRow>
        <FieldRow label="Port">
          <input
            type="number"
            placeholder="5432"
            value={current.port || '5432'}
            onChange={(e) => setF('port', e.target.value)}
            className="input"
          />
        </FieldRow>
      </div>

      <FieldRow label="Database">
        <input
          type="text"
          placeholder="customers"
          value={current.database || ''}
          onChange={(e) => setF('database', e.target.value)}
          className="input"
        />
      </FieldRow>

      <FieldRow label="Username">
        <input
          type="text"
          placeholder="readonly_user"
          value={current.user || ''}
          onChange={(e) => setF('user', e.target.value)}
          className="input"
        />
      </FieldRow>

      <FieldRow label="Password">
        <input
          type="password"
          placeholder="Set a new password…"
          value={current.password === '••••••••' ? '' : (current.password || '')}
          onChange={(e) => setF('password', e.target.value)}
          className="input"
        />
      </FieldRow>

      <Toggle
        checked={current.enabled === 'true'}
        onChange={(v) => setF('enabled', v ? 'true' : 'false')}
        label="Enable customer database lookup"
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => save.mutate(form ?? {})}
          disabled={!form || save.isPending}
          className="btn-primary disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>

        <button
          onClick={() => { setTestResult(null); testMutation.mutate(); }}
          disabled={testMutation.isPending}
          className="btn-secondary disabled:opacity-50"
        >
          {testMutation.isPending ? 'Testing…' : 'Test Connection'}
        </button>

        {saved && (
          <span className="flex items-center gap-1 text-green-600 text-sm">
            <CheckCircle className="w-4 h-4" /> Saved
          </span>
        )}
        {save.isError && (
          <span className="flex items-center gap-1 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4" /> {save.error?.message}
          </span>
        )}
      </div>

      {testResult && (
        <div
          className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
            testResult.ok
              ? 'bg-green-50 text-green-700 border border-green-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          {testResult.ok ? 'Connection successful' : testResult.error || 'Connection failed'}
        </div>
      )}
    </div>
  );
}

// ─── CAMS Tab ─────────────────────────────────────────────────────────────────

function CamsTab() {
  const qc = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [testResult, setTestResult] = useState(null);

  const { data: settings, isLoading } = useQuery({
    queryKey: ['settings', 'cams'],
    queryFn: () => settingsApi.getGroup('cams'),
  });

  const { data: camsStatus } = useQuery({
    queryKey: ['settings', 'cams', 'status'],
    queryFn: () => settingsApi.getCamsStatus(),
    refetchInterval: 30000,
  });

  const [form, setForm] = useState(null);
  const current = form ?? settings ?? {};
  const setF = (k, v) => setForm((f) => ({ ...(f ?? settings ?? {}), [k]: v }));

  const save = useMutation({
    mutationFn: (data) => settingsApi.updateGroup('cams', data),
    onSuccess: (data) => {
      qc.setQueryData(['settings', 'cams'], data);
      qc.invalidateQueries({ queryKey: ['settings', 'cams', 'status'] });
      setForm(null);
      setSaved(true);
      setTimeout(() => setSaved(false), 2000);
    },
  });

  const testMutation = useMutation({
    mutationFn: () => settingsApi.testCams(),
    onSuccess: (data) => { setTestResult(data); qc.invalidateQueries({ queryKey: ['settings', 'cams', 'status'] }); },
    onError: (err) => setTestResult({ ok: false, error: err.message }),
  });

  if (isLoading) return <div className="p-4 text-gray-400">Loading…</div>;

  return (
    <div className="space-y-6 max-w-lg">
      {/* Connection Status */}
      <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-700/30 rounded-lg border border-gray-200 dark:border-gray-700">
        <div>
          <p className="text-xs text-gray-400 uppercase tracking-wider mb-1">Connection Status</p>
          <StatusDot status={camsStatus?.status || 'disabled'} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <FieldRow label="Host">
          <input
            type="text"
            placeholder="192.168.1.100"
            value={current.host || ''}
            onChange={(e) => setF('host', e.target.value)}
            className="input"
          />
        </FieldRow>
        <FieldRow label="Port">
          <input
            type="number"
            placeholder="446"
            value={current.port || '446'}
            onChange={(e) => setF('port', e.target.value)}
            className="input"
          />
        </FieldRow>
      </div>

      <FieldRow label="Database">
        <input
          type="text"
          placeholder="CAMS"
          value={current.database || ''}
          onChange={(e) => setF('database', e.target.value)}
          className="input"
        />
      </FieldRow>

      <FieldRow label="Username">
        <input
          type="text"
          placeholder="cams_user"
          value={current.user || ''}
          onChange={(e) => setF('user', e.target.value)}
          className="input"
        />
      </FieldRow>

      <FieldRow label="Password">
        <input
          type="password"
          placeholder="Set a new password…"
          value={current.password === '••••••••' ? '' : (current.password || '')}
          onChange={(e) => setF('password', e.target.value)}
          className="input"
        />
      </FieldRow>

      <Toggle
        checked={current.enabled === 'true'}
        onChange={(v) => setF('enabled', v ? 'true' : 'false')}
        label="Enable CAMS integration"
      />

      <div className="flex flex-wrap items-center gap-3">
        <button
          onClick={() => save.mutate(form ?? {})}
          disabled={!form || save.isPending}
          className="btn-primary disabled:opacity-50"
        >
          {save.isPending ? 'Saving…' : 'Save'}
        </button>

        <button
          onClick={() => { setTestResult(null); testMutation.mutate(); }}
          disabled={testMutation.isPending}
          className="btn-secondary disabled:opacity-50"
        >
          {testMutation.isPending ? 'Testing…' : 'Test Connection'}
        </button>

        {saved && (
          <span className="flex items-center gap-1 text-green-600 text-sm">
            <CheckCircle className="w-4 h-4" /> Saved
          </span>
        )}
        {save.isError && (
          <span className="flex items-center gap-1 text-red-600 text-sm">
            <AlertCircle className="w-4 h-4" /> {save.error?.message}
          </span>
        )}
      </div>

      {testResult && (
        <div
          className={`flex items-center gap-2 p-3 rounded-lg text-sm ${
            testResult.ok
              ? 'bg-green-50 text-green-700 border border-green-200'
              : 'bg-red-50 text-red-700 border border-red-200'
          }`}
        >
          {testResult.ok ? (
            <CheckCircle className="w-4 h-4 flex-shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 flex-shrink-0" />
          )}
          {testResult.ok ? 'Connection successful' : testResult.error || 'Connection failed'}
        </div>
      )}
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

const TABS = [
  { id: '3cx', label: 'Telephony' },
  { id: 'customer_db', label: 'Database' },
  { id: 'cams', label: 'CAMS' },
];

export function AdminIntegrationsPage() {
  const [activeTab, setActiveTab] = useState('3cx');

  return (
    <div className="p-6 max-w-3xl mx-auto">
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900 dark:text-gray-100">Integrations</h1>
        <p className="text-sm text-gray-500">Configure 3CX telephony, Azure Database and CAMS</p>
      </div>

      {/* Tab bar */}
      <div className="flex gap-1 mb-6 border-b border-gray-200 dark:border-gray-700">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-medium border-b-2 -mb-px transition-colors ${
              activeTab === tab.id
                ? 'border-blue-600 text-blue-600'
                : 'border-transparent text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeTab === '3cx' && <CxTab />}
      {activeTab === 'customer_db' && <CustomerDbTab />}
      {activeTab === 'cams' && <CamsTab />}
    </div>
  );
}
