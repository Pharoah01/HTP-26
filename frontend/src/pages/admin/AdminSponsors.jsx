import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { sponsorsApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import Modal from '../../components/ui/Modal.jsx';

const TIER_OPTIONS = ['title', 'platinum', 'gold', 'silver', 'voucher', 'community'];

function SponsorForm({ open, onClose, initial, onSaved }) {
  const [form, setForm] = useState({ name: '', tier: 'title', logoUrl: '', website: '', tagline: '', description: '', sortOrder: 0, isActive: true });
  const [saving, setSaving] = useState(false);
  const { success, error: toastError } = useToast();

  useEffect(() => {
    if (initial) {
      setForm({
        name: initial.name || '',
        tier: initial.tier || 'title',
        logoUrl: initial.logoUrl || '',
        website: initial.website || '',
        tagline: initial.tagline || '',
        description: initial.description || '',
        sortOrder: initial.sortOrder ?? 0,
        isActive: initial.isActive ?? true,
      });
    } else {
      setForm({ name: '', tier: 'title', logoUrl: '', website: '', tagline: '', description: '', sortOrder: 0, isActive: true });
    }
  }, [open, initial]);

  async function handleSave() {
    if (!form.name.trim()) return;
    setSaving(true);
    try {
      const data = { ...form, name: form.name.trim(), logoUrl: form.logoUrl.trim() || null, website: form.website.trim() || null, tagline: form.tagline.trim() || null, description: form.description.trim() || null, sortOrder: Number(form.sortOrder) };
      if (initial) {
        await sponsorsApi.update(initial.id, data);
        success('Sponsor updated');
      } else {
        await sponsorsApi.create(data);
        success('Sponsor created');
      }
      onSaved();
      onClose();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to save');
    } finally { setSaving(false); }
  }

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit Sponsor' : 'Add Sponsor'} size="md">
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <label className="text-xs text-purple-2 uppercase tracking-widest">Name</label>
          <input className="input text-sm" value={form.name} onChange={(e) => setForm(f => ({ ...f, name: e.target.value }))} maxLength={100} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-purple-2 uppercase tracking-widest">Tier</label>
          <select className="input text-sm" value={form.tier} onChange={(e) => setForm(f => ({ ...f, tier: e.target.value }))}>
            {TIER_OPTIONS.map(t => <option key={t} value={t}>{t.charAt(0).toUpperCase() + t.slice(1)}</option>)}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-purple-2 uppercase tracking-widest">Logo URL</label>
          <input className="input text-sm" value={form.logoUrl} onChange={(e) => setForm(f => ({ ...f, logoUrl: e.target.value }))} placeholder="https://..." />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-purple-2 uppercase tracking-widest">Website</label>
          <input className="input text-sm" value={form.website} onChange={(e) => setForm(f => ({ ...f, website: e.target.value }))} placeholder="https://..." />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-purple-2 uppercase tracking-widest">Tagline</label>
          <input className="input text-sm" value={form.tagline} onChange={(e) => setForm(f => ({ ...f, tagline: e.target.value }))} maxLength={200} />
        </div>
        <div className="flex flex-col gap-1">
          <label className="text-xs text-purple-2 uppercase tracking-widest">Description</label>
          <textarea className="input text-sm resize-none" rows={2} value={form.description} onChange={(e) => setForm(f => ({ ...f, description: e.target.value }))} maxLength={500} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-1">
            <label className="text-xs text-purple-2 uppercase tracking-widest">Sort Order</label>
            <input className="input text-sm" type="number" value={form.sortOrder} onChange={(e) => setForm(f => ({ ...f, sortOrder: e.target.value }))} />
          </div>
          <div className="flex flex-col gap-1">
            <label className="text-xs text-purple-2 uppercase tracking-widest">Active</label>
            <label className="flex items-center gap-2 mt-1 cursor-pointer">
              <input type="checkbox" checked={form.isActive} onChange={(e) => setForm(f => ({ ...f, isActive: e.target.checked }))} className="accent-purple" />
              <span className="text-xs text-muted">{form.isActive ? 'Visible' : 'Hidden'}</span>
            </label>
          </div>
        </div>
        <div className="flex gap-2 mt-2">
          <button type="button" onClick={handleSave} disabled={saving || !form.name.trim()} className="btn-primary text-xs px-4 py-2 flex-1">
            {saving ? '...' : initial ? 'Save' : 'Create'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-2">Cancel</button>
        </div>
      </div>
    </Modal>
  );
}

export default function AdminSponsors() {
  const [sponsors, setSponsors] = useState([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState(null);
  const { success, error: toastError } = useToast();

  async function load() {
    setLoading(true);
    try {
      const r = await sponsorsApi.list();
      setSponsors(r.data.data.sponsors || []);
    } catch { /* ignore */ }
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  async function handleDelete(id, name) {
    if (!confirm(`Delete "${name}"?`)) return;
    try {
      await sponsorsApi.remove(id);
      success('Sponsor deleted');
      load();
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to delete');
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="glow-title text-2xl">Sponsors</h1>
        <button type="button" onClick={() => { setEditTarget(null); setFormOpen(true); }} className="btn-primary text-xs px-4 py-2">
          + Add Sponsor
        </button>
      </div>

      {loading ? <div className="skeleton h-64" /> : sponsors.length === 0 ? (
        <p className="text-muted text-sm">No sponsors configured.</p>
      ) : (
        <div className="flex flex-col gap-3">
          {sponsors.map((s) => (
            <div key={s.id} className="card flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                {s.logoUrl && (
                  <img src={s.logoUrl} alt={s.name} className="h-8 max-w-[80px] object-contain brightness-0 invert" />
                )}
                <div className="flex flex-col gap-0.5 min-w-0">
                  <p className="font-pixel text-xs truncate">{s.name}</p>
                  <p className="text-xs text-muted">{s.tier} · order: {s.sortOrder}</p>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className={`badge text-xs ${s.isActive ? 'badge-green' : 'badge-red'}`}>
                  {s.isActive ? 'Active' : 'Hidden'}
                </span>
                <button type="button" onClick={() => { setEditTarget(s); setFormOpen(true); }} className="btn-secondary text-xs px-3 py-1.5">Edit</button>
                <button type="button" onClick={() => handleDelete(s.id, s.name)} className="btn-danger text-xs px-3 py-1.5">Delete</button>
              </div>
            </div>
          ))}
        </div>
      )}

      <SponsorForm open={formOpen} onClose={() => setFormOpen(false)} initial={editTarget} onSaved={load} />
    </div>
  );
}
