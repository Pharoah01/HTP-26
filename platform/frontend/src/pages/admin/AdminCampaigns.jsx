import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import Modal from '../../components/ui/Modal.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';

const STATUS_COLORS = {
  draft: 'text-muted', scheduled: 'text-yellow-400', sending: 'text-purple-2', sent: 'text-green-400', failed: 'text-red-400',
};

const FILTER_STATUSES = ['CONFIRMED', 'WAITLISTED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'RSVP_DECLINED', 'FINAL_PENDING', 'FINAL_CONFIRMED', 'FINAL_DECLINED', 'NO_SHOW'];

export default function AdminCampaigns() {
  const { user } = useAuthStore();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [sendTarget, setSendTarget] = useState(null);
  const [previewCount, setPreviewCount] = useState(null);
  const { success, error: toastError } = useToast();

  async function load() {
    setLoading(true);
    try {
      const r = await api.get('/campaigns');
      setCampaigns(r.data.data.campaigns || []);
    } catch { setCampaigns([]); }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function handleSend(id) {
    try {
      const r = await api.post(`/campaigns/${id}/send`);
      success(`Sending to ${r.data.data.recipientCount} recipients`);
      setSendTarget(null);
      load();
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed to send'); }
  }

  async function handleDelete(id) {
    try {
      await api.delete(`/campaigns/${id}`);
      success('Campaign deleted');
      load();
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="glow-title text-2xl">Email Campaigns</h1>
        <button type="button" onClick={() => setComposerOpen(true)} className="btn-primary text-xs px-4 py-2.5">
          + New Campaign
        </button>
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <div className="flex flex-col gap-3">
          {campaigns.length === 0 && <p className="text-muted text-sm">No campaigns yet.</p>}
          {campaigns.map((c) => (
            <div key={c.id} className="card flex flex-col gap-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="font-pixel text-xs">{c.name}</p>
                  <p className="text-xs text-muted mt-1">{c.subject}</p>
                </div>
                <span className={`text-xs font-pixel uppercase ${STATUS_COLORS[c.status]}`}>{c.status}</span>
              </div>
              <div className="flex items-center gap-3 text-xs text-muted">
                <span>Recipients: {c.recipientCount}</span>
                <span>Sent: {c.sentCount}</span>
                {c.failedCount > 0 && <span className="text-red-400">Failed: {c.failedCount}</span>}
                <span>{new Date(c.createdAt).toLocaleDateString()}</span>
              </div>
              {c.status === 'draft' && (
                <div className="flex gap-2 mt-1">
                  <button type="button" onClick={() => setSendTarget(c)} className="btn-primary text-xs px-3 py-2">Send Now</button>
                  <button type="button" onClick={() => handleDelete(c.id)} className="btn-danger text-xs px-3 py-2">Delete</button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Composer Modal */}
      <CampaignComposer open={composerOpen} onClose={() => setComposerOpen(false)} onSaved={load} />

      {/* Send Confirmation */}
      <ConfirmModal
        open={!!sendTarget}
        onConfirm={() => handleSend(sendTarget?.id)}
        onCancel={() => setSendTarget(null)}
        title="Send Campaign"
        message={`Send "${sendTarget?.name}" to all matching recipients? This cannot be undone.`}
        confirmLabel="Send Now"
        cancelLabel="Cancel"
        variant="danger"
      />
    </div>
  );
}

function CampaignComposer({ open, onClose, onSaved }) {
  const [form, setForm] = useState({ name: '', subject: '', body: '', eventId: '', status: '' });
  const [events, setEvents] = useState([]);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const { success, error: toastError } = useToast();

  useEffect(() => {
    if (open) {
      api.get('/events').then(r => setEvents(r.data.data.events || [])).catch(() => {});
      setForm({ name: '', subject: '', body: '', eventId: '', status: '' });
      setPreview(null);
    }
  }, [open]);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function handlePreview() {
    const filters = {};
    if (form.eventId) filters.eventId = form.eventId;
    if (form.status) filters.status = form.status;
    try {
      const r = await api.post('/campaigns/preview-recipients', { filters });
      setPreview(r.data.data);
    } catch { setPreview(null); }
  }

  async function handleSave() {
    if (!form.subject.trim() || !form.body.trim()) { toastError('Subject and body required'); return; }
    setSaving(true);
    const filters = {};
    if (form.eventId) filters.eventId = form.eventId;
    if (form.status) filters.status = form.status;
    try {
      await api.post('/campaigns', { name: form.name || form.subject, subject: form.subject, body: form.body, filters });
      success('Campaign saved as draft');
      onSaved();
      onClose();
    } catch (e) { toastError(e.response?.data?.error?.message || 'Failed'); }
    finally { setSaving(false); }
  }

  if (!open) return null;

  return (
    <Modal open={open} onClose={onClose} title="New Email Campaign" size="lg">
      <div className="flex flex-col gap-4 max-h-[80vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <p className="text-xs text-purple-2 uppercase tracking-widest">Campaign Name</p>
            <input className="input text-sm" value={form.name} onChange={e => set('name', e.target.value)} placeholder="June RSVP Reminder" />
          </div>
          <div className="flex flex-col gap-1">
            <p className="text-xs text-purple-2 uppercase tracking-widest">Event Filter</p>
            <select className="input text-sm" value={form.eventId} onChange={e => set('eventId', e.target.value)}>
              <option value="">All Participants</option>
              {events.map(ev => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
            </select>
          </div>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Status Filter</p>
          <select className="input text-sm" value={form.status} onChange={e => set('status', e.target.value)}>
            <option value="">All Statuses</option>
            {FILTER_STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </select>
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Subject</p>
          <input className="input text-sm" value={form.subject} onChange={e => set('subject', e.target.value)} placeholder="Important Update - {{event_name}} | HTP 2026" />
        </div>

        <div className="flex flex-col gap-1">
          <p className="text-xs text-purple-2 uppercase tracking-widest">Body (HTML supported, use {'{{name}}'} {'{{htp_id}}'} {'{{event_name}}'} variables)</p>
          <textarea className="input text-sm font-mono resize-none" rows={8} value={form.body} onChange={e => set('body', e.target.value)}
            placeholder={'<p>Hi {{name}},</p>\n<p>Your registration for {{event_name}} has been confirmed.</p>'} />
        </div>

        {/* Preview */}
        <div className="flex items-center gap-3">
          <button type="button" onClick={handlePreview} className="btn-secondary text-xs px-3 py-2">Preview Recipients</button>
          {preview && <span className="text-xs text-green-400">{preview.count} recipients will receive this email</span>}
        </div>
        {preview && preview.sample.length > 0 && (
          <div className="border border-border-accent p-2 max-h-32 overflow-y-auto">
            {preview.sample.map((r, i) => (
              <p key={i} className="text-xs text-muted">{r.name} ({r.email})</p>
            ))}
            {preview.count > 10 && <p className="text-xs text-purple-2">...and {preview.count - 10} more</p>}
          </div>
        )}

        <div className="flex gap-2 pt-2">
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-xs px-4 py-3 flex-1">
            {saving ? '...' : 'Save as Draft'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-3">Cancel</button>
        </div>
      </div>
    </Modal>
  );
}
