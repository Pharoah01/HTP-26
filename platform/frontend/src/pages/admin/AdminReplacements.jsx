import { useEffect, useState } from 'react';
import { replacementsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import Modal from '../../components/ui/Modal.jsx';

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
          <button onClick={handleConfirm} disabled={loading} className="btn-primary text-xs px-4 py-2 flex-1">
            {loading ? '...' : 'Approve'}
          </button>
          <button onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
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
          <button onClick={handleConfirm} disabled={loading} className="btn-danger text-xs px-4 py-2 flex-1">
            {loading ? '...' : 'Reject'}
          </button>
          <button onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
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
  const [approveTarget, setApproveTarget] = useState(null);
  const [rejectTarget, setRejectTarget]   = useState(null);
  const { success, error: toastError } = useToast();

  async function load(s = statusFilter) {
    setLoading(true);
    const r = await replacementsApi.list(s ? { status: s } : {});
    setItems(r.data.data.replacements);
    setLoading(false);
  }

  useEffect(() => { load(statusFilter); }, [statusFilter]);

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
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="glow-title text-2xl">Replacements</h1>
        <div className="flex gap-2 flex-wrap">
          {STATUS_FILTERS.map((s) => (
            <button key={s || 'all'} onClick={() => setStatus(s)}
              className={`text-xs px-3 py-2.5 border font-pixel flex-1 sm:flex-none ${statusFilter === s ? 'border-purple bg-purple text-white' : 'border-border-accent text-muted'}`}>
              {s || 'All'}
            </button>
          ))}
        </div>
      </div>

      {loading ? <div className="skeleton h-64" /> : items.length === 0 ? (
        <p className="text-muted text-sm">No replacement requests{statusFilter ? ` with status ${statusFilter}` : ''}.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((r) => (
            <div key={r.id} className="card flex flex-col sm:flex-row sm:items-start justify-between gap-3">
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
                {r.status === 'REQUESTED' && (
                  <>
                    <button onClick={() => setApproveTarget(r.id)} disabled={actionId === r.id} className="btn-primary text-xs px-3 py-2.5 flex-1 sm:flex-none">
                      Approve
                    </button>
                    <button onClick={() => setRejectTarget(r.id)} disabled={actionId === r.id} className="btn-danger text-xs px-3 py-2.5 flex-1 sm:flex-none">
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
    </div>
  );
}
