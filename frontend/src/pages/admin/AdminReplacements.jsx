import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { replacementsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import Modal from '../../components/ui/Modal.jsx';
import { downloadCsv } from '../../utils/exportCsv.js';

const STATUS_CLS = { REQUESTED:'badge-yellow', APPROVED:'badge-green', REJECTED:'badge-red', COMPLETED:'badge' };
const STATUS_FILTERS = ['', 'REQUESTED', 'APPROVED', 'REJECTED', 'COMPLETED'];

function ApproveModal({ open, onClose, onConfirm, loading }) {
  const [email, setEmail] = useState('');
  function handleConfirm() { onConfirm(email.trim() || undefined); }
  return (
    <Modal open={open} onClose={onClose} title="Approve Replacement">
      <div className="flex flex-col gap-3">
        <p className="text-sm text-muted">
          Enter the replacement participant's email, or leave blank to generate a temporary walk-in HTP-ID.
        </p>
        <input
          className="input text-sm"
          type="email"
          placeholder="replacement@email.com (optional)"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoFocus
        />
        <div className="border border-border-accent p-3 text-xs text-muted">
          <p className="text-purple-2 font-pixel text-xs mb-1">Walk-in path</p>
          Leave email blank to auto-generate a temporary HTP-ID for an unregistered walk-in participant.
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={handleConfirm} disabled={loading} className="btn-primary text-xs px-4 py-2 flex-1">
            {loading ? '...' : 'Approve'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
        </div>
      </div>
    </Modal>
  );
}

function RejectModal({ open, onClose, onConfirm, loading }) {
  const [reason, setReason] = useState('');
  function handleConfirm() { onConfirm(reason.trim()); setReason(''); }
  return (
    <Modal open={open} onClose={onClose} title="Reject Replacement">
      <div className="flex flex-col gap-3">
        <textarea
          className="input text-sm resize-none"
          rows={3}
          placeholder="Reason for rejection (optional)"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          maxLength={500}
          autoFocus
        />
        <div className="flex gap-2">
          <button type="button" onClick={handleConfirm} disabled={loading} className="btn-danger text-xs px-4 py-2 flex-1">
            {loading ? '...' : 'Reject'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminReplacements() {
  const [items, setItems]         = useState([]);
  const [loading, setLoading]     = useState(true);
  const [actionId, setActionId]   = useState(null);
  const [statusFilter, setStatus] = useState('REQUESTED');
  const [repSearch, setRepSearch] = useState('');
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget]   = useState(null);
  const [detailTarget, setDetailTarget]   = useState(null);
  const { success, error: toastError } = useToast();
  const { user } = useAuthStore();

  async function load(s = statusFilter) {
    setLoading(true);
    const r = await replacementsApi.list(s ? { status: s } : {});
    setItems(r.data.data.replacements);
    setLoading(false);
  }

  function handleExport() {
    const rows = items.map((r) => ({
      Event: r.event?.name || '',
      OriginalUser: r.originalUser?.profile?.fullName || r.originalUser?.htpId || '',
      ReplacementUser: r.replacementUser?.profile?.fullName || r.replacementUser?.htpId || '',
      Status: r.status,
      TempHtpId: r.tempHtpId || '',
      RequestedAt: r.requestedAt ? new Date(r.requestedAt).toISOString() : '',
      ApprovedAt: r.approvedAt ? new Date(r.approvedAt).toISOString() : '',
    }));
    downloadCsv(rows, 'replacements_export');
  }

  useEffect(() => { load(statusFilter); }, [statusFilter]);

  useEffect(() => {
    if (!detailTarget) return;
    function handler(e) { if (e.key === 'Escape') setDetailTarget(null); }
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [detailTarget]);

  async function approve(id, replacementEmail) {
    setActionId(id);
    try {
      await replacementsApi.approve(id, { replacementEmail });
      success(replacementEmail ? 'Replacement approved' : 'Walk-in temp ID generated');
      setApproveTarget(null);
      await load();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to approve');
    } finally { setActionId(null); }
  }

  async function reject(id, reason) {
    setActionId(id);
    try {
      await replacementsApi.reject(id, { reason });
      success('Replacement rejected');
      setRejectTarget(null);
      await load();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to reject');
    } finally { setActionId(null); }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="glow-title text-2xl">Replacements</h1>
        <div className="flex gap-2 flex-wrap">
          {STATUS_FILTERS.map((s) => (
            <button type="button" key={s || 'all'} onClick={() => setStatus(s)}
              className={`text-xs px-3 py-2.5 border font-pixel flex-1 sm:flex-none ${statusFilter === s ? 'border-purple bg-purple text-white' : 'border-border-accent text-muted'}`}>
              {s || 'All'}
            </button>
          ))}
          <input
            className="input text-sm w-full sm:w-48"
            placeholder="Search name / HTP-ID..."
            value={repSearch}
            onChange={(e) => setRepSearch(e.target.value)}
          />
          {user?.role !== 'ADMIN' && <button type="button" onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>}
        </div>
      </div>

      {loading ? <div className="skeleton h-64" /> : items.length === 0 ? (
        <p className="text-muted text-sm">No replacement requests{statusFilter ? ` with status ${statusFilter}` : ''}.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {items.filter(r => {
            if (!repSearch) return true;
            const q = repSearch.toLowerCase();
            return r.originalUser?.profile?.fullName?.toLowerCase().includes(q) ||
              r.originalUser?.htpId?.toLowerCase().includes(q) ||
              r.replacementUser?.profile?.fullName?.toLowerCase().includes(q) ||
              r.replacementUser?.htpId?.toLowerCase().includes(q) ||
              r.event?.name?.toLowerCase().includes(q);
          }).map((r) => (
            <div key={r.id} className="card flex flex-col sm:flex-row sm:items-start justify-between gap-3 cursor-pointer" onClick={() => setDetailTarget(r)}>
              <div className="flex flex-col gap-1">
                <p className="font-pixel text-xs">
                  Original: {r.originalUser?.profile?.fullName || r.originalUser?.htpId}
                </p>
                <p className="text-muted text-xs">{r.originalUser?.htpId}</p>
                {r.replacementUser && (
                  <p className="text-xs text-green-400">
                    Replacement: {r.replacementUser?.profile?.fullName || r.replacementUser?.htpId}
                  </p>
                )}
                {r.tempHtpId && (
                  <p className="text-xs text-purple-2 font-mono">Temp ID: {r.tempHtpId}</p>
                )}
                {r.reason && <p className="text-xs text-muted">Reason: {r.reason}</p>}
                <p className="text-xs text-muted">
                  {new Date(r.requestedAt).toLocaleString('en-IN', { dateStyle:'short', timeStyle:'short' })}
                </p>
              </div>
              <div className="flex items-center gap-2 flex-wrap shrink-0">
                <span className={`badge text-xs ${STATUS_CLS[r.status]}`}>{r.status}</span>
                {user?.role !== 'ADMIN' && r.status === 'REQUESTED' && (
                  <>
                    <button type="button" onClick={() => setApproveTarget(r.id)} disabled={actionId === r.id} className="btn-primary text-xs px-3 py-2.5 flex-1 sm:flex-none">
                      Approve
                    </button>
                    <button type="button" onClick={() => setRejectTarget(r.id)} disabled={actionId === r.id} className="btn-danger text-xs px-3 py-2.5 flex-1 sm:flex-none">
                      Reject
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ApproveModal
        open={!!approveTarget}
        onClose={() => setApproveTarget(null)}
        onConfirm={(email) => approve(approveTarget, email)}
        loading={actionId === approveTarget}
      />
      <RejectModal
        open={!!rejectTarget}
        onClose={() => setRejectTarget(null)}
        onConfirm={(reason) => reject(rejectTarget, reason)}
        loading={actionId === rejectTarget}
      />

      <ReplacementDetailPanel replacement={detailTarget} onClose={() => setDetailTarget(null)} />
    </div>
  );
}

function ReplacementDetailPanel({ replacement, onClose }) {
  if (!replacement) return null;
  const r = replacement;
  return (
    <>
      <div className={`fixed inset-0 z-40 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${r ? 'opacity-100' : 'opacity-0 pointer-events-none'}`} onClick={onClose} />
      <div className={`fixed inset-y-0 right-0 z-50 w-full max-w-md transition-transform duration-300 ${r ? 'translate-x-0' : 'translate-x-full'}`} style={{ borderLeft: '2px solid #9b7dff' }}>
        <div className="h-full overflow-y-auto bg-[#0a0714] flex flex-col">
          <div className="flex items-center justify-between p-4 border-b border-[#2e2350]">
            <h2 className="font-pixel text-sm text-purple-2">Replacement Details</h2>
            <button type="button" onClick={onClose} className="btn-secondary text-xs px-2 py-1">Close</button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            {/* Status */}
            <span className={`badge text-xs w-fit ${STATUS_CLS[r.status]}`}>{r.status}</span>

            {/* Event */}
            {r.event && (
              <div className="card flex flex-col gap-1">
                <p className="kicker text-xs">Event</p>
                <p className="font-pixel text-xs">{r.event.name}</p>
                <p className="text-xs text-muted">{r.event.day}</p>
              </div>
            )}

            {/* Original Participant */}
            <div className="card flex flex-col gap-1">
              <p className="kicker text-xs">Original Participant</p>
              <p className="font-pixel text-xs">{r.originalUser?.profile?.fullName || r.originalUser?.htpId || '\u2014'}</p>
              <p className="text-xs text-muted">{r.originalUser?.htpId}</p>
              <p className="text-xs text-muted">{r.originalUser?.email}</p>
              {r.originalUser?.profile?.phone && <p className="text-xs text-muted">Phone: {r.originalUser.profile.phone}</p>}
              {r.originalUser?.profile?.collegeName && <p className="text-xs text-purple-2">{r.originalUser.profile.collegeName}</p>}
            </div>

            {/* Replacement Participant */}
            {r.replacementUser && (
              <div className="card flex flex-col gap-1 border-green-700">
                <p className="kicker text-xs text-green-400">Replacement Participant</p>
                <p className="font-pixel text-xs">{r.replacementUser?.profile?.fullName || r.replacementUser?.htpId || '\u2014'}</p>
                <p className="text-xs text-muted">{r.replacementUser?.htpId}</p>
                <p className="text-xs text-muted">{r.replacementUser?.email}</p>
                {r.replacementUser?.profile?.phone && <p className="text-xs text-muted">Phone: {r.replacementUser.profile.phone}</p>}
                {r.replacementUser?.profile?.collegeName && <p className="text-xs text-purple-2">{r.replacementUser.profile.collegeName}</p>}
              </div>
            )}

            {/* Temp ID */}
            {r.tempHtpId && (
              <div className="card flex flex-col gap-1 border-purple">
                <p className="kicker text-xs">Temporary HTP-ID</p>
                <p className="font-pixel text-sm text-purple-2">{r.tempHtpId}</p>
              </div>
            )}

            {/* Reason */}
            {r.reason && (
              <div className="card flex flex-col gap-1">
                <p className="kicker text-xs">Reason / Details</p>
                <p className="text-xs text-muted whitespace-pre-wrap">{r.reason.replace(/\s*\|\s*/g, '\n')}</p>
              </div>
            )}

            {/* Timestamps */}
            <div className="card flex flex-col gap-1">
              <p className="kicker text-xs">Timeline</p>
              <p className="text-xs text-muted">Requested: {new Date(r.requestedAt).toLocaleString()}</p>
              {r.approvedAt && <p className="text-xs text-green-400">Approved: {new Date(r.approvedAt).toLocaleString()}</p>}
              {r.completedAt && <p className="text-xs text-muted">Completed: {new Date(r.completedAt).toLocaleString()}</p>}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
