import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { downloadCsv } from '../../utils/exportCsv.js';

const SEV_CLS = { LOW: 'badge', MEDIUM: 'badge-yellow', HIGH: 'badge-red', CRITICAL: 'badge-red' };
const STATUS_CLS = { OPEN: 'badge-red', INVESTIGATING: 'badge-yellow', RESOLVED: 'badge-green', CLOSED: 'badge' };

export default function AdminIncidents() {
  const [incidents, setIncidents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [resolvingId, setResolvingId] = useState(null);
  const { success, error: toastError } = useToast();

  async function load() {
    setLoading(true);
    const r = await adminApi.incidents();
    setIncidents(r.data.data.incidents);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  function handleExport() {
    const rows = incidents.map((inc) => ({
      Title: inc.title || '',
      Severity: inc.severity || '',
      Status: inc.status || '',
      Reporter: inc.reporter?.profile?.fullName || inc.reporter?.htpId || '',
      CreatedAt: inc.createdAt ? new Date(inc.createdAt).toISOString() : '',
      ResolvedAt: inc.resolvedAt ? new Date(inc.resolvedAt).toISOString() : '',
    }));
    downloadCsv(rows, 'incidents_export');
  }

  async function handleResolve(id) {
    setResolvingId(id);
    try {
      await adminApi.resolveIncident(id);
      await load();
      success('Incident resolved');
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to resolve');
    } finally {
      setResolvingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="glow-title text-2xl">Incidents</h1>
        <button type="button" onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>
      </div>

      {loading ? <div className="skeleton h-64" /> : incidents.length === 0
        ? <p className="text-muted text-sm">No incidents reported.</p>
        : (
          <div className="flex flex-col gap-3">
            {incidents.map((inc) => (
              <div key={inc.id} className="card flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3 flex-wrap">
                  <div className="flex flex-col gap-1">
                    <p className="font-pixel text-xs">{inc.title}</p>
                    <p className="text-muted text-xs">{inc.description}</p>
                    <p className="text-xs text-muted">
                      Reported by: {inc.reporter?.profile?.fullName || inc.reporter?.htpId || '—'}
                      {' · '}
                      {new Date(inc.createdAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className={`badge text-xs ${SEV_CLS[inc.severity] || 'badge'}`}>{inc.severity}</span>
                    <span className={`badge text-xs ${STATUS_CLS[inc.status] || 'badge'}`}>{inc.status}</span>
                    {inc.status === 'OPEN' && (
                      <button
                        onClick={() => handleResolve(inc.id)}
                        disabled={resolvingId === inc.id}
                        className="btn-secondary text-xs px-3 py-2.5 w-full sm:w-auto"
                      >
                        {resolvingId === inc.id ? '...' : 'Resolve'}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      }
    </div>
  );
}
