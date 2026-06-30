import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { adminApi } from '../../api/index.js';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import { downloadCsv } from '../../utils/exportCsv.js';

const EMAIL_TYPES = [
  'welcome', 'registration_confirmed', 'registration_cancelled', 'waitlist_promoted',
  'team_created', 'team_invite', 'team_member_joined',
  'attendance_confirmed', 'certificate_issued', 'replacement_approved', 'general',
];

const STATUS_OPTIONS = [
  { value: '',       label: 'All Status'  },
  { value: 'sent',   label: 'Sent'        },
  { value: 'failed', label: 'Failed'      },
  { value: 'dev',    label: 'Dev (no SMTP)' },
];

const TYPE_OPTIONS = [
  { value: '', label: 'All Types' },
  ...EMAIL_TYPES.map((t) => ({ value: t, label: t.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) })),
];

const STATUS_CLS = {
  sent:   'badge-green',
  failed: 'badge-red',
  dev:    'badge-yellow',
};

const PAGE_SIZE = 50;

export default function AdminEmailLogs() {
  const [logs, setLogs]       = useState([]);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage]       = useState(1);
  const [type, setType]       = useState('');
  const [status, setStatus]   = useState('');
  const [search, setSearch]   = useState('');
  const [expanded, setExpanded] = useState(null);
  const { success, error: toastError } = useToast();

  const load = useCallback(async (p = 1, t = type, s = status, q = search) => {
    setLoading(true);
    try {
      const r = await adminApi.emailLogs({
        type: t || undefined,
        status: s || undefined,
        search: q || undefined,
        page: p,
        limit: PAGE_SIZE,
      });
      setLogs(r.data.data.logs);
      setTotal(r.data.meta?.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, []);

  function handleExport() {
    const rows = logs.map((log) => ({
      Timestamp: log.createdAt ? new Date(log.createdAt).toISOString() : '',
      To: log.to || '',
      Subject: log.subject || '',
      Type: log.type || '',
      Status: log.status || '',
      MessageId: log.messageId || '',
    }));
    downloadCsv(rows, 'email_logs_export');
  }

  async function handleRetryFailed() {
    if (!confirm('Retry all failed emails? This will re-send them in the background.')) return;
    try {
      const r = await api.post('/admin/retry-failed-emails');
      success(r.data.data.message || 'Retrying failed emails');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to retry');
    }
  }

  useEffect(() => { load(1, type, status, search); setPage(1); }, [type, status]);
  useEffect(() => { load(page, type, status, search); }, [page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function handleSearch(e) {
    setSearch(e.target.value);
    clearTimeout(window._emailSearchTimer);
    window._emailSearchTimer = setTimeout(() => {
      setPage(1);
      load(1, type, status, e.target.value);
    }, 300);
  }

  return (
    <div className="flex flex-col gap-5">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="glow-title text-2xl">
          Email Logs <span className="text-muted text-sm font-mono normal-case">({total})</span>
        </h1>
        <div className="flex gap-2">
          <button type="button" onClick={handleRetryFailed} className="btn-primary text-xs px-3 py-2">Retry Failed Emails</button>
          <button type="button" onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-3 items-end">
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Type</p>
          <CyberSelect value={type} onChange={(v) => setType(v)} options={TYPE_OPTIONS} className="w-full lg:w-52" />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Status</p>
          <CyberSelect value={status} onChange={(v) => setStatus(v)} options={STATUS_OPTIONS} className="w-full lg:w-40" />
        </div>
        <div className="flex flex-col gap-1 sm:col-span-2 lg:flex-1 lg:min-w-[200px]">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Search</p>
          <input
            className="input text-sm"
            placeholder="Email address or subject..."
            value={search}
            onChange={handleSearch}
          />
        </div>
        {(type || status || search) && (
          <button
            onClick={() => { setType(''); setStatus(''); setSearch(''); setPage(1); load(1,'','',''); }}
            className="btn-secondary text-xs px-3 py-2.5 self-end"
          >
            Clear
          </button>
        )}
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <>
          {logs.length === 0 ? (
            <p className="text-muted text-sm text-center py-8">No email logs found.</p>
          ) : (
            <div className="flex flex-col gap-1 max-h-[65vh] overflow-y-auto">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="border border-border bg-bg flex flex-col cursor-pointer hover:border-border-accent transition-colors"
                  onClick={() => setExpanded((p) => p === log.id ? null : log.id)}
                >
                  {/* Summary row */}
                  <div className="px-3 py-2.5 flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted shrink-0 w-28 sm:w-36">
                      {new Date(log.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'medium' })}
                    </span>
                    <span className={`badge text-xs shrink-0 ${STATUS_CLS[log.status] || 'badge'}`}>
                      {log.status}
                    </span>
                    <span className="badge text-xs shrink-0 border-purple text-purple-2">
                      {log.type?.replace(/_/g, ' ')}
                    </span>
                    <span className="text-text shrink-0 font-mono">{log.to}</span>
                    <span className="text-muted truncate flex-1 min-w-0">{log.subject}</span>
                    <span className="text-border-accent shrink-0">{expanded === log.id ? '▲' : '▼'}</span>
                  </div>

                  {/* Expanded */}
                  {expanded === log.id && (
                    <div className="border-t border-border px-4 py-3 flex flex-col gap-2 bg-[rgba(14,10,30,0.8)]">
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 text-xs">
                        <Detail label="To"         value={log.to} />
                        <Detail label="Subject"    value={log.subject} />
                        <Detail label="Type"       value={log.type} />
                        <Detail label="Status"     value={log.status} />
                        <Detail label="Message ID" value={log.messageId} mono />
                        <Detail label="User ID"    value={log.userId} mono />
                        <Detail label="Sent At"    value={new Date(log.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'long' })} />
                      </div>
                      {log.metadata && (
                        <div className="mt-1">
                          <p className="text-xs text-purple-2 uppercase tracking-widest mb-1">Metadata</p>
                          <pre className="text-xs text-muted bg-bg border border-border p-2 overflow-x-auto">
                            {JSON.stringify(log.metadata, null, 2)}
                          </pre>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3 pt-2">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">← Prev</button>
              <span className="text-xs text-muted font-pixel">Page {page} / {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">Next →</button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function Detail({ label, value, mono }) {
  if (!value) return null;
  return (
    <div className="flex flex-col gap-0.5">
      <p className="text-purple-2 uppercase tracking-widest" style={{ fontSize: '0.6rem' }}>{label}</p>
      <p className={`text-text ${mono ? 'font-mono' : ''}`} style={{ fontSize: '0.7rem', wordBreak: 'break-all' }}>{value}</p>
    </div>
  );
}
