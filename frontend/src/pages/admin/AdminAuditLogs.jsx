import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { adminApi } from '../../api/index.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import { downloadCsv } from '../../utils/exportCsv.js';

const ALL_ACTIONS = [
  'CREATE','READ','UPDATE','DELETE','LOGIN','LOGOUT','SCAN','APPROVE','REJECT',
  'REVOKE','OVERRIDE','EXPORT','ASSIGN_ROLE','MARK_ATTENDANCE','GENERATE_CERT',
  'REPLACEMENT_REQUEST','REPLACEMENT_APPROVE','INCIDENT_CREATE','INCIDENT_RESOLVE',
];

const ALL_RESOURCES = [
  'user','event','registration','team','qr_token','attendance',
  'replacement','certificate','incident','session',
];

const ACTION_CLS = {
  CREATE:'badge-green', DELETE:'badge-red', LOGIN:'badge-purple', LOGOUT:'badge',
  SCAN:'badge-green', REVOKE:'badge-red', OVERRIDE:'badge-yellow',
  MARK_ATTENDANCE:'badge-green', ASSIGN_ROLE:'badge-yellow',
  REPLACEMENT_APPROVE:'badge-green', INCIDENT_CREATE:'badge-red',
  INCIDENT_RESOLVE:'badge-green', UPDATE:'badge', EXPORT:'badge-yellow',
};

const PAGE_SIZE = 50;

export default function AdminAuditLogs() {
  const [logs, setLogs]       = useState([]);
  const [total, setTotal]     = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);

  // Filters
  const [action, setAction]     = useState('');
  const [resource, setResource] = useState('');
  const [page, setPage]         = useState(1);

  const load = useCallback(async (p = page, act = action, res = resource) => {
    setLoading(true);
    try {
      const r = await adminApi.auditLogs({ action: act || undefined, resource: res || undefined, page: p, limit: PAGE_SIZE });
      setLogs(r.data.data.logs);
      setTotal(r.data.meta?.total ?? r.data.data.logs.length);
    } finally {
      setLoading(false);
    }
  }, [page, action, resource]);

  function handleExport() {
    const rows = logs.map((log) => ({
      Timestamp: log.createdAt ? new Date(log.createdAt).toISOString() : '',
      Actor: log.actor?.profile?.fullName || log.actor?.htpId || 'system',
      Action: log.action,
      Resource: log.resource,
      ResourceId: log.resourceId || '',
      IP: log.ipAddress || '',
    }));
    downloadCsv(rows, 'audit_logs_export');
  }

  useEffect(() => { load(1, action, resource); setPage(1); }, [action, resource]);
  useEffect(() => { load(page, action, resource); }, [page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  function toggle(id) { setExpanded((p) => p === id ? null : id); }

  return (
    <div className="flex flex-col gap-4">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="glow-title text-2xl">
          Audit Logs <span className="text-muted text-sm font-mono normal-case">({total})</span>
        </h1>
        <button type="button" onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap gap-3 items-end">
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Action</p>
          <CyberSelect
            value={action}
            onChange={(v) => setAction(v)}
            options={[{ value: '', label: 'All Actions' }, ...ALL_ACTIONS.map((a) => ({ value: a, label: a }))]}
            placeholder="All Actions"
            className="w-full lg:w-44"
          />
        </div>
        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Resource</p>
          <CyberSelect
            value={resource}
            onChange={(v) => setResource(v)}
            options={[{ value: '', label: 'All Resources' }, ...ALL_RESOURCES.map((r) => ({ value: r, label: r }))]}
            placeholder="All Resources"
            className="w-full lg:w-40"
          />
        </div>
        {(action || resource) && (
          <button type="button" onClick={() => { setAction(''); setResource(''); }} className="btn-secondary text-xs px-3 py-2.5 self-end">
            Clear Filters
          </button>
        )}
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <>
          <div className="flex flex-col gap-1 max-h-[65vh] overflow-y-auto">
            {logs.length === 0 && (
              <p className="text-muted text-sm text-center py-8">No logs match the current filters.</p>
            )}
            {logs.map((log) => (
              <div key={log.id}
                className="border border-border bg-bg flex flex-col cursor-pointer hover:border-border-accent transition-colors"
                onClick={() => toggle(log.id)}
              >
                {/* Summary row */}
                <div className="px-3 py-2 flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-muted shrink-0 w-28 sm:w-36">
                    {new Date(log.createdAt).toLocaleString('en-IN', { dateStyle:'short', timeStyle:'medium' })}
                  </span>
                  <span className={`${ACTION_CLS[log.action] || 'badge'} text-xs shrink-0`}>{log.action}</span>
                  <span className="text-purple-2 shrink-0">{log.resource}</span>
                  <span className="font-pixel text-xs text-text shrink-0">{log.actor?.profile?.fullName || log.actor?.htpId || 'system'}</span>
                  {log.targetUser && log.targetUser.htpId !== log.actor?.htpId && (
                    <span className="text-muted shrink-0">→ {log.targetUser.profile?.fullName || log.targetUser.htpId}</span>
                  )}
                  {log.ipAddress && <span className="text-muted shrink-0 ml-auto">{log.ipAddress}</span>}
                  <span className="text-border-accent shrink-0">{expanded === log.id ? '▲' : '▼'}</span>
                </div>

                {/* Expanded detail */}
                {expanded === log.id && (
                  <div className="border-t border-border px-4 py-3 flex flex-col gap-2 bg-[rgba(14,10,30,0.8)]">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-1 text-xs">
                      <Detail label="Actor Name"    value={log.actor?.profile?.fullName} />
                      <Detail label="Actor HTP-ID"  value={log.actor?.htpId} />
                      <Detail label="Actor Email"   value={log.actor?.email} />
                      <Detail label="Action"        value={log.action} />
                      <Detail label="Resource"      value={log.resource} />
                      <Detail label="Resource ID"   value={log.resourceId} mono />
                      {log.targetUser && <>
                        <Detail label="Target Name"   value={log.targetUser.profile?.fullName} />
                        <Detail label="Target HTP-ID" value={log.targetUser.htpId} />
                        <Detail label="Target Email"  value={log.targetUser.email} />
                      </>}
                      <Detail label="IP Address"    value={log.ipAddress} mono />
                      <Detail label="Timestamp"     value={new Date(log.createdAt).toLocaleString('en-IN', { timeZone:'Asia/Kolkata', dateStyle:'medium', timeStyle:'long' })} />
                      {log.userAgent && <Detail label="User Agent" value={log.userAgent} className="col-span-2 sm:col-span-3" />}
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

function Detail({ label, value, mono, className = '' }) {
  if (!value) return null;
  return (
    <div className={`flex flex-col gap-0.5 ${className}`}>
      <p className="text-purple-2 uppercase tracking-widest" style={{ fontSize:'0.6rem' }}>{label}</p>
      <p className={`text-text ${mono ? 'font-mono' : ''}`} style={{ fontSize:'0.7rem', wordBreak:'break-all' }}>{value}</p>
    </div>
  );
}
