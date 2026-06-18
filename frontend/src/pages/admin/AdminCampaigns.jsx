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

const FILTER_STATUSES = ['REGISTERED', 'CONFIRMED', 'WAITLISTED', 'RSVP_PENDING', 'RSVP_CONFIRMED', 'RSVP_DECLINED', 'RSVP_EXPIRED', 'NO_SHOW'];

export default function AdminCampaigns() {
  const { user } = useAuthStore();
  const [campaigns, setCampaigns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [composerOpen, setComposerOpen] = useState(false);
  const [sendTarget, setSendTarget] = useState(null);
  const [viewRecipients, setViewRecipients] = useState(null);
  const [recipientsList, setRecipientsList] = useState(null);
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
            <div key={c.id} className="card flex flex-col gap-3 p-4">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-pixel text-xs truncate">{c.name}</p>
                  <p className="text-xs text-muted mt-1 truncate">{c.subject}</p>
                </div>
                <span className={`text-xs font-pixel uppercase shrink-0 ${STATUS_COLORS[c.status]}`}>{c.status}</span>
              </div>

              {/* Metrics */}
              <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                <span>Recipients: <strong className="text-text">{c.recipientCount}</strong></span>
                <span>Sent: <strong className="text-green-400">{c.sentCount}</strong></span>
                {c.failedCount > 0 && <span>Failed: <strong className="text-red-400">{c.failedCount}</strong></span>}
                <span>{new Date(c.createdAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              </div>

              {/* Filters applied */}
              {c.filters && Object.keys(c.filters).length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {c.filters.eventId && <span className="text-xs bg-purple/10 border border-purple/30 text-purple-2 px-2 py-0.5">Event filtered</span>}
                  {c.filters.status && <span className="text-xs bg-purple/10 border border-purple/30 text-purple-2 px-2 py-0.5">Status: {Array.isArray(c.filters.status) ? c.filters.status.join(', ') : c.filters.status}</span>}
                  {c.filters.teamLeadersOnly && <span className="text-xs bg-purple/10 border border-purple/30 text-purple-2 px-2 py-0.5">Team Leaders Only</span>}
                </div>
              )}

              {/* Actions */}
              <div className="flex flex-wrap gap-2">
                {c.status === 'draft' && (
                  <>
                    <button type="button" onClick={() => setSendTarget(c)} className="btn-primary text-xs px-3 py-2">Send Now</button>
                    <button type="button" onClick={() => setViewRecipients(c)} className="btn-secondary text-xs px-3 py-2">View Recipients</button>
                    <button type="button" onClick={() => handleDelete(c.id)} className="text-xs border border-red-700 text-red-400 px-3 py-2 hover:bg-red-900/20">Delete</button>
                  </>
                )}
                {(c.status === 'sent' || c.status === 'sending') && (
                  <button type="button" onClick={() => setViewRecipients(c)} className="btn-secondary text-xs px-3 py-2">View Recipients</button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Recipients Modal */}
      {viewRecipients && (
        <RecipientsModal
          campaign={viewRecipients}
          onClose={() => { setViewRecipients(null); setRecipientsList(null); }}
        />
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
  const [form, setForm] = useState({ name: '', subject: '', body: '', eventId: '', status: '', audience: 'registered' });
  const [events, setEvents] = useState([]);
  const [preview, setPreview] = useState(null);
  const [saving, setSaving] = useState(false);
  const { success, error: toastError } = useToast();

  useEffect(() => {
    if (open) {
      api.get('/events').then(r => setEvents(r.data.data.events || [])).catch(() => {});
      setForm({ name: '', subject: '', body: '', eventId: '', status: '', audience: 'registered' });
      setPreview(null);
    }
  }, [open]);

  function set(k, v) { setForm(f => ({ ...f, [k]: v })); }

  async function handlePreview() {
    const filters = {};
    if (form.audience === 'all') filters.allUsers = true;
    if (form.eventId && form.audience !== 'all') filters.eventId = form.eventId;
    if (form.status && form.audience !== 'all') filters.status = form.status;
    try {
      const r = await api.post('/campaigns/preview-recipients', { filters });
      setPreview(r.data.data);
    } catch { setPreview(null); }
  }

  async function handleSave() {
    if (!form.subject.trim() || !form.body.trim()) { toastError('Subject and body required'); return; }
    setSaving(true);
    const filters = {};
    if (form.audience === 'all') filters.allUsers = true;
    if (form.eventId && form.audience !== 'all') filters.eventId = form.eventId;
    if (form.status && form.audience !== 'all') filters.status = form.status;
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
            <p className="text-xs text-purple-2 uppercase tracking-widest">Send To</p>
            <select className="input text-sm" value={form.audience} onChange={e => set('audience', e.target.value)}>
              <option value="registered">Registered Participants (filtered)</option>
              <option value="all">All Users (everyone on platform)</option>
            </select>
          </div>
        </div>

        {form.audience !== 'all' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <p className="text-xs text-purple-2 uppercase tracking-widest">Event Filter</p>
              <select className="input text-sm" value={form.eventId} onChange={e => set('eventId', e.target.value)}>
                <option value="">All Events</option>
                {events.map(ev => <option key={ev.id} value={ev.id}>{ev.name}</option>)}
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <p className="text-xs text-purple-2 uppercase tracking-widest">Status Filter</p>
              <select className="input text-sm" value={form.status} onChange={e => set('status', e.target.value)}>
                <option value="">All Statuses</option>
                {FILTER_STATUSES.map(s => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
              </select>
            </div>
          </div>
        )}

        {form.audience === 'all' && (
          <p className="text-xs text-yellow-400 border border-yellow-800/50 bg-yellow-900/10 p-2">
            This will send to ALL users who have completed their profile on the platform, regardless of registration status.
          </p>
        )}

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


function RecipientsModal({ campaign, onClose }) {
  const [recipients, setRecipients] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const r = await api.post('/campaigns/preview-recipients', { filters: campaign.filters || {} });
        setRecipients(r.data.data);
      } catch { setRecipients({ count: 0, sample: [] }); }
      setLoading(false);
    }
    load();
  }, [campaign]);

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/80 backdrop-blur-sm p-0 sm:p-4" onClick={onClose}>
      <div className="card w-full sm:max-w-lg flex flex-col gap-4 p-5 rounded-t-lg sm:rounded-none max-h-[85vh] overflow-hidden" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between">
          <p className="font-pixel text-xs text-purple-2">Recipients — {campaign.name}</p>
          <button onClick={onClose} className="text-xs text-muted hover:text-text">✕</button>
        </div>

        {loading ? (
          <div className="skeleton h-32" />
        ) : (
          <>
            <div className="flex gap-3 text-xs">
              <span className="text-text">Total: <strong className="text-purple-2">{recipients?.count || 0}</strong></span>
              {campaign.sentCount > 0 && <span className="text-green-400">Sent: {campaign.sentCount}</span>}
              {campaign.failedCount > 0 && <span className="text-red-400">Failed: {campaign.failedCount}</span>}
            </div>

            <div className="overflow-y-auto max-h-[60vh] border border-border-accent">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-[#0a0714]">
                  <tr className="border-b border-border-accent">
                    <th className="text-left p-2 text-purple-2 font-pixel">Name</th>
                    <th className="text-left p-2 text-purple-2 font-pixel">Email</th>
                    <th className="text-left p-2 text-purple-2 font-pixel">HTP-ID</th>
                  </tr>
                </thead>
                <tbody>
                  {(recipients?.sample || []).map((r, i) => (
                    <tr key={i} className="border-b border-border-accent/50 hover:bg-purple/5">
                      <td className="p-2 text-text">{r.name || '—'}</td>
                      <td className="p-2 text-muted">{r.email}</td>
                      <td className="p-2 text-purple-2">{r.htpId || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {recipients?.count > recipients?.sample?.length && (
                <p className="text-xs text-muted text-center py-2">Showing first {recipients.sample.length} of {recipients.count} recipients</p>
              )}
            </div>
          </>
        )}

        <button onClick={onClose} className="btn-secondary text-xs py-2.5 w-full">Close</button>
      </div>
    </div>
  );
}
