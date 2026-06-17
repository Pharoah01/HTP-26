import { useState } from 'react';
import Modal from '../ui/Modal.jsx';

const STATUSES = ['PRESENT', 'ABSENT', 'EXCUSED'];

export default function OverrideModal({ open, onClose, onSubmit, loading }) {
  const [status, setStatus] = useState('PRESENT');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  async function handleSubmit() {
    if (!reason.trim()) { setError('Reason is required'); return; }
    setError('');
    await onSubmit({ status, reason: reason.trim() });
    setReason('');
  }

  return (
    <Modal open={open} onClose={onClose} title="Override Attendance">
      <div className="flex flex-col gap-3">
        <div className="flex gap-2">
          {STATUSES.map((s) => (
            <button type="button" key={s} onClick={() => setStatus(s)}
              className={`text-xs px-3 py-2 border font-pixel ${status === s ? 'border-purple bg-purple text-white' : 'border-border-accent text-muted'}`}
            >
              {s}
            </button>
          ))}
        </div>
        <textarea
          className="input text-sm resize-none" rows={3}
          placeholder="Reason for override (required)"
          value={reason} onChange={(e) => setReason(e.target.value)}
          maxLength={500} autoFocus
        />
        {error && <p className="text-red-400 text-xs">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={handleSubmit} disabled={loading} className="btn-primary text-xs px-4 py-2 flex-1">
            {loading ? '...' : 'Confirm Override'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
