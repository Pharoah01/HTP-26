import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import api from '../../api/client.js';
import { useToast } from '../../hooks/useToast.js';
import Modal from '../../components/ui/Modal.jsx';
import CyberSelect from '../../components/ui/CyberSelect.jsx';
import ConfirmModal from '../../components/ui/ConfirmModal.jsx';
import EventRegistrations from '../../components/admin/EventRegistrations.jsx';

const DAYS    = ['DAY1','DAY2','DAY3','DAY4','DAY5'];
const FORMATS = ['INDIVIDUAL','TEAM'];
const DAY_LABEL = { DAY1:'Expert Talk', DAY2:'Masterclass', DAY3:'CSS Battle', DAY4:'CTF', DAY5:'Hackathon' };

const DAY_OPTIONS    = DAYS.map((d) => ({ value: d, label: `${d} — ${DAY_LABEL[d]}` }));
const FORMAT_OPTIONS = FORMATS.map((f) => ({ value: f, label: f }));

const EMPTY_FORM = {
  slug:'', name:'', description:'', day:'DAY1',
  date:'', startDate:'', startTimeVal:'', endDate:'', endTimeVal:'',
  venue:'', format:'INDIVIDUAL', capacity:160, teamMinSize:'', teamMaxSize:'',
  tags:'', posterUrl:'', rules:'',
  plusCode:'', building:'', floor:'', room:'', venueInstructions:'', mapsUrl:'', reportingTime:'',
  rsvpDeadline1:'', rsvpDeadline2:'',
};

// Combine a date string (YYYY-MM-DD) and time string (HH:MM) into an ISO string
function toIso(date, time) {
  if (!date) return undefined;
  const combined = time ? `${date}T${time}:00` : `${date}T00:00:00`;
  return new Date(combined).toISOString();
}

// Extract date part (YYYY-MM-DD) from ISO string
function isoToDate(iso) {
  if (!iso) return '';
  return new Date(iso).toISOString().slice(0, 10);
}

// Extract time part (HH:MM) from ISO string
function isoToTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

function EventFormModal({ open, onClose, initial, onSaved }) {
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState('');
  const { success, error: toastError } = useToast();

  useEffect(() => {
    if (!open) return;
    if (initial) {
      setForm({
        slug: initial.slug || '',
        name: initial.name || '',
        description: initial.description || '',
        day: initial.day || 'DAY1',
        date: isoToDate(initial.date),
        startDate: isoToDate(initial.startTime),
        startTimeVal: isoToTime(initial.startTime),
        endDate: isoToDate(initial.endTime),
        endTimeVal: isoToTime(initial.endTime),
        venue: initial.venue || '',
        format: initial.format || 'INDIVIDUAL',
        capacity: initial.capacity ?? 160,
        teamMinSize: initial.teamMinSize ?? '',
        teamMaxSize: initial.teamMaxSize ?? '',
        tags: (initial.tags || []).join(', '),
        posterUrl: initial.posterUrl || '',
        plusCode: initial.plusCode || '',
        building: initial.building || '',
        floor: initial.floor || '',
        room: initial.room || '',
        venueInstructions: initial.venueInstructions || '',
        mapsUrl: initial.mapsUrl || '',
        reportingTime: initial.reportingTime || '',
        rsvpDeadline1: initial.rsvpDeadline1 ? isoToDate(initial.rsvpDeadline1) + 'T' + isoToTime(initial.rsvpDeadline1) : '',
        rsvpDeadline2: initial.rsvpDeadline2 ? isoToDate(initial.rsvpDeadline2) + 'T' + isoToTime(initial.rsvpDeadline2) : '',
        rules: initial.rules ? JSON.stringify(initial.rules, null, 2) : '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
    setErr('');
  }, [open, initial]);

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSave() {
    setErr('');
    const payload = {
      slug: form.slug.trim(),
      name: form.name.trim(),
      description: form.description.trim(),
      day: form.day,
      date: toIso(form.date),
      startTime: toIso(form.startDate, form.startTimeVal),
      endTime: toIso(form.endDate, form.endTimeVal),
      venue: form.venue.trim(),
      format: form.format,
      capacity: Number(form.capacity),
      tags: form.tags ? form.tags.split(',').map((t) => t.trim()).filter(Boolean) : [],
      posterUrl: form.posterUrl.trim() || null,
      plusCode: form.plusCode?.trim() || null,
      building: form.building?.trim() || null,
      floor: form.floor?.trim() || null,
      room: form.room?.trim() || null,
      venueInstructions: form.venueInstructions?.trim() || null,
      mapsUrl: form.mapsUrl?.trim() || null,
      reportingTime: form.reportingTime?.trim() || null,
      rsvpDeadline1: form.rsvpDeadline1 ? new Date(form.rsvpDeadline1).toISOString() : null,
      rsvpDeadline2: form.rsvpDeadline2 ? new Date(form.rsvpDeadline2).toISOString() : null,
    };
    if (form.format === 'TEAM') {
      payload.teamMinSize = Number(form.teamMinSize) || undefined;
      payload.teamMaxSize = Number(form.teamMaxSize) || undefined;
    }
    if (form.rules.trim()) {
      try { payload.rules = JSON.parse(form.rules); }
      catch { setErr('Rules must be valid JSON'); return; }
    }

    setSaving(true);
    try {
      if (initial) {
        await api.patch(`/events/${initial.id}`, payload);
        success(`${payload.name} updated`);
      } else {
        await api.post('/events', payload);
        success(`${payload.name} created`);
      }
      onSaved();
      onClose();
    } catch (e) {
      const msg = e.response?.data?.error?.message || 'Save failed';
      setErr(msg);
      toastError(msg);
    } finally {
      setSaving(false);
    }
  }

  const isTeam = form.format === 'TEAM';

  return (
    <Modal open={open} onClose={onClose} title={initial ? 'Edit Event' : 'Create Event'} size="lg">
      <div className="flex flex-col gap-3 max-h-[80vh] overflow-y-auto pr-1">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Event Name">
            <input className="input text-sm" value={form.name}
              onChange={(e) => {
                const name = e.target.value;
                // Auto-generate slug from name (internal use only — not shown in URL)
                const autoSlug = name.toLowerCase()
                  .replace(/[^a-z0-9\s-]/g, '')
                  .replace(/\s+/g, '-')
                  .replace(/-+/g, '-')
                  .slice(0, 80);
                set('name', name);
                if (!initial) set('slug', autoSlug); // only auto-fill on create
              }}
              placeholder="24-Hour Hackathon" maxLength={120} />
          </Field>
          <Field label="Venue">
            <input className="input text-sm" value={form.venue} onChange={(e) => set('venue', e.target.value)} placeholder="Career Nexus Hub" maxLength={200} />
          </Field>
        </div>
        {/* Slug is internal-only — hidden from UI, auto-generated from name */}
        <input type="hidden" value={form.slug} />
        <Field label="Description">
          <textarea className="input text-sm resize-none" rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} maxLength={2000} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day">
            <CyberSelect value={form.day} onChange={(v) => set('day', v)} options={DAY_OPTIONS} />
          </Field>
          <Field label="Participation">
            <CyberSelect value={form.format} onChange={(v) => set('format', v)} options={FORMAT_OPTIONS} />
          </Field>
        </div>
        {/* Date/time — 3 columns on desktop, stacked on mobile */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Event Date">
            <input className="input text-sm" type="date" value={form.date}
              onChange={(e) => set('date', e.target.value)} />
          </Field>
          <Field label="Start Date & Time">
            <input className="input text-sm mb-1" type="date" value={form.startDate}
              onChange={(e) => set('startDate', e.target.value)} />
            <input className="input text-sm" type="time" value={form.startTimeVal}
              onChange={(e) => set('startTimeVal', e.target.value)} />
          </Field>
          <Field label="End Date & Time">
            <input className="input text-sm mb-1" type="date" value={form.endDate}
              onChange={(e) => set('endDate', e.target.value)} />
            <input className="input text-sm" type="time" value={form.endTimeVal}
              onChange={(e) => set('endTimeVal', e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="Capacity">
            <input className="input text-sm" type="number" min={1} value={form.capacity} onChange={(e) => set('capacity', e.target.value)} />
          </Field>
          {isTeam && (
            <>
              <Field label="Min Team Size">
                <input className="input text-sm" type="number" min={1} value={form.teamMinSize} onChange={(e) => set('teamMinSize', e.target.value)} />
              </Field>
              <Field label="Max Team Size">
                <input className="input text-sm" type="number" min={1} value={form.teamMaxSize} onChange={(e) => set('teamMaxSize', e.target.value)} />
              </Field>
            </>
          )}
        </div>
        <Field label="Tags (comma-separated)">
          <input className="input text-sm" value={form.tags} onChange={(e) => set('tags', e.target.value)} placeholder="ctf, security, hacking" />
        </Field>
        <Field label="Poster URL">
          <input className="input text-sm" value={form.posterUrl || ''} onChange={(e) => set('posterUrl', e.target.value)} placeholder="/brochures/event-name.jpeg or https://..." />
        </Field>
        <Field label="Plus Code">
          <input className="input text-sm" value={form.plusCode || ''} onChange={(e) => set('plusCode', e.target.value)} placeholder="V6C9+9W7" maxLength={20} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <Field label="Building">
            <input className="input text-sm" value={form.building || ''} onChange={(e) => set('building', e.target.value)} placeholder="Block 5" maxLength={100} />
          </Field>
          <Field label="Floor">
            <input className="input text-sm" value={form.floor || ''} onChange={(e) => set('floor', e.target.value)} placeholder="2nd Floor" maxLength={50} />
          </Field>
          <Field label="Room">
            <input className="input text-sm" value={form.room || ''} onChange={(e) => set('room', e.target.value)} placeholder="Lab 204" maxLength={50} />
          </Field>
        </div>
        <Field label="Venue Instructions">
          <input className="input text-sm" value={form.venueInstructions || ''} onChange={(e) => set('venueInstructions', e.target.value)} placeholder="Near Seminar Hall, enter through North Gate" maxLength={300} />
        </Field>
        <Field label="Google Maps URL">
          <input className="input text-sm" value={form.mapsUrl || ''} onChange={(e) => set('mapsUrl', e.target.value)} placeholder="https://maps.google.com/?q=..." />
        </Field>
        <Field label="Reporting Time">
          <input className="input text-sm" value={form.reportingTime || ''} onChange={(e) => set('reportingTime', e.target.value)} placeholder="9:00 AM" maxLength={20} />
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="RSVP Round 1 Deadline">
            <input className="input text-sm" type="datetime-local" value={form.rsvpDeadline1 || ''} onChange={(e) => set('rsvpDeadline1', e.target.value)} />
          </Field>
          <Field label="RSVP Round 2 Deadline">
            <input className="input text-sm" type="datetime-local" value={form.rsvpDeadline2 || ''} onChange={(e) => set('rsvpDeadline2', e.target.value)} />
          </Field>
        </div>
        <Field label="Rules (JSON array, optional)">
          <textarea className="input text-sm font-mono resize-none" rows={3} value={form.rules}
            onChange={(e) => set('rules', e.target.value)}
            placeholder={'[{"title":"General","items":["Rule 1","Rule 2"]}]'} />
        </Field>
        {err && <p className="text-red-400 text-xs">{err}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={handleSave} disabled={saving} className="btn-primary text-xs px-4 py-3 flex-1">
            {saving ? '...' : initial ? 'Save Changes' : 'Create Event'}
          </button>
          <button type="button" onClick={onClose} className="btn-secondary text-xs px-4 py-3">Cancel</button>
        </div>
      </div>
    </Modal>
  );
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs text-purple-2 uppercase tracking-widest">{label}</p>
      {children}
    </div>
  );
}

export default function AdminEvents() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionId, setActionId] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null); // event to delete
  const [deleting, setDeleting] = useState(false);
  const { success, error: toastError, warn } = useToast();

  async function load() {
    setLoading(true);
    try {
      const r = await api.get('/events');
      setEvents(r.data.data.events);
    } catch (e) {
      const msg = e.response?.data?.error?.message || e.message || 'Failed to load events';
      console.error('AdminEvents load error:', e.response?.status, e.response?.data || e.message);
      toastError(msg);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  async function toggleOpen(ev) {
    setActionId(ev.id + '_open');
    try {
      await api.patch(`/events/${ev.id}/open`);
      setEvents((prev) => prev.map((e) => e.id === ev.id ? { ...e, isOpen: !e.isOpen } : e));
      success(ev.isOpen ? `${ev.name} - registration closed` : `${ev.name} - registration opened`);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to update event');
    } finally { setActionId(null); }
  }

  async function toggleLock(ev) {
    setActionId(ev.id + '_lock');
    try {
      await api.patch(`/events/${ev.id}/lock`);
      setEvents((prev) => prev.map((e) => e.id === ev.id ? { ...e, isLocked: !e.isLocked } : e));
      success(ev.isLocked ? `${ev.name} - attendance unlocked` : `${ev.name} - attendance locked`);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to update event');
    } finally { setActionId(null); }
  }

  async function handleDelete(ev) {
    setDeleteTarget(ev);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/events/${deleteTarget.id}`);
      setEvents((prev) => prev.filter((e) => e.id !== deleteTarget.id));
      warn(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to delete event');
    } finally {
      setDeleting(false);
    }
  }

  function openCreate() { setEditing(null); setFormOpen(true); }
  function openEdit(ev) { setEditing(ev); setFormOpen(true); }

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <ConfirmModal
        open={!!deleteTarget}
        onConfirm={confirmDelete}
        onCancel={() => setDeleteTarget(null)}
        title="Delete Event"
        message={deleteTarget ? `Delete "${deleteTarget.name}"? This cannot be undone. All registrations and QR tokens will be affected.` : ''}
        confirmLabel="Yes, Delete"
        cancelLabel="Cancel"
        variant="danger"
        loading={deleting}
      />
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="glow-title text-2xl">Events</h1>
        <button type="button" onClick={openCreate} className="btn-primary text-xs px-4 py-2">+ Create Event</button>
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <div className="flex flex-col gap-3">
          {events.map((ev) => (
            <div key={ev.id} className="card flex flex-col gap-3">
              <div className="flex flex-col gap-1">
                <p className="font-pixel text-xs">{ev.name}</p>
                <p className="text-muted text-xs">{ev.day} · {ev.venue} · Capacity: {ev.capacity}</p>
                <p className="text-xs text-purple-2">Registered: {ev._count?.registrations ?? ev.confirmedCount ?? 0}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => toggleOpen(ev)}
                  disabled={actionId === ev.id + '_open'}
                  className={`text-xs px-3 py-2.5 border font-pixel flex-1 sm:flex-none ${ev.isOpen ? 'border-green-600 text-green-400' : 'border-red-600 text-red-400'}`}
                >
                  {actionId === ev.id + '_open' ? '...' : ev.isOpen ? 'OPEN - Close' : 'CLOSED - Open'}
                </button>
                <button
                  onClick={() => toggleLock(ev)}
                  disabled={actionId === ev.id + '_lock'}
                  className={`text-xs px-3 py-2.5 border font-pixel flex-1 sm:flex-none ${ev.isLocked ? 'border-yellow-600 text-yellow-400' : 'border-border-accent text-muted'}`}
                >
                  {actionId === ev.id + '_lock' ? '...' : ev.isLocked ? 'Locked' : 'Unlocked'}
                </button>
                <button type="button" onClick={() => openEdit(ev)} className="btn-secondary text-xs px-3 py-2.5">Edit</button>
                <button type="button" onClick={() => handleDelete(ev)} disabled={actionId === ev.id + '_del' || deleting} className="btn-danger text-xs px-3 py-2.5">
                  Delete
                </button>
              </div>
              <EventRegistrations eventId={ev.id} eventName={ev.name} />
            </div>
          ))}
        </div>
      )}

      <EventFormModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        initial={editing}
        onSaved={load}
      />
    </div>
  );
}
