import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { profileApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';

const YEAR_OPTIONS = [
  { value: 'YEAR_I',   label: 'I Year'   },
  { value: 'YEAR_II',  label: 'II Year'  },
  { value: 'YEAR_III', label: 'III Year' },
  { value: 'YEAR_IV',  label: 'IV Year'  },
];

const USER_TYPE_OPTIONS = [
  { value: 'STUDENT',      label: 'Student'              },
  { value: 'PROFESSIONAL', label: 'Working Professional' },
];

export default function ProfileCompletePage() {
  const navigate = useNavigate();
  const { user, setUser } = useAuthStore();
  const [form, setForm] = useState({
    fullName: '', phone: '', city: '', userType: 'STUDENT',
    yearOfStudy: '', department: '', collegeName: '',
    designation: '', organization: '',
  });
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  function set(k, v) { setForm((f) => ({ ...f, [k]: v })); }

  async function handleSubmit(e) {
    e.preventDefault();
    setSaving(true); setError('');
    const payload = {
      fullName: form.fullName, phone: form.phone || undefined,
      city: form.city || undefined, userType: form.userType,
      ...(form.userType === 'STUDENT'
        ? { yearOfStudy: form.yearOfStudy || undefined, department: form.department, collegeName: form.collegeName }
        : { designation: form.designation, organization: form.organization }),
    };
    try {
      await profileApi.complete(payload);
      setUser({ ...user, profileComplete: true });
      navigate('/dashboard', { replace: true });
    } catch (e) {
      setError(e.response?.data?.error?.message || 'Failed to save profile');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-lg mx-auto px-3 sm:px-4 md:px-0 flex flex-col gap-6">
      <div>
        <p className="kicker">One-time setup</p>
        <h1 className="glow-title mt-2 text-2xl">Complete Profile</h1>
        <p className="text-muted text-sm mt-1">Required before registering for events.</p>
      </div>

      <form onSubmit={handleSubmit} className="card flex flex-col gap-4">
        <Field label="Full Name" required>
          <input className="input" value={form.fullName} onChange={(e) => set('fullName', e.target.value)} maxLength={100} required />
        </Field>
        <Field label="Phone" required>
          <input className="input" value={form.phone} onChange={(e) => set('phone', e.target.value.replace(/[^0-9]/g, '').slice(0, 10))} placeholder="10-digit mobile" maxLength={10} inputMode="numeric" />
        </Field>
        <Field label="City">
          <input className="input" value={form.city} onChange={(e) => set('city', e.target.value)} maxLength={100} />
        </Field>
        <Field label="I am a">
          <CyberSelect
            value={form.userType}
            onChange={(v) => set('userType', v)}
            options={USER_TYPE_OPTIONS}
          />
        </Field>

        {form.userType === 'STUDENT' ? (
          <>
            <Field label="Year of Study" required>
              <CyberSelect
                value={form.yearOfStudy}
                onChange={(v) => set('yearOfStudy', v)}
                options={YEAR_OPTIONS}
                placeholder="Select year"
              />
            </Field>
            <Field label="Department" required>
              <input className="input" value={form.department} onChange={(e) => set('department', e.target.value)} maxLength={100} required />
            </Field>
            <Field label="College Name" required>
              <input className="input" value={form.collegeName} onChange={(e) => set('collegeName', e.target.value)} maxLength={150} required />
            </Field>
          </>
        ) : (
          <>
            <Field label="Designation" required>
              <input className="input" value={form.designation} onChange={(e) => set('designation', e.target.value)} maxLength={100} required />
            </Field>
            <Field label="Organization" required>
              <input className="input" value={form.organization} onChange={(e) => set('organization', e.target.value)} maxLength={150} required />
            </Field>
          </>
        )}

        {error && <p className="text-red-400 text-xs">{error}</p>}
        <button type="submit" disabled={saving} className="btn-primary text-xs w-full sm:w-auto">
          {saving ? 'Saving...' : 'Complete Profile'}
        </button>
      </form>
    </div>
  );
}

function Field({ label, required, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-purple-2 uppercase tracking-widest">
        {label}{required && ' *'}
      </label>
      {children}
    </div>
  );
}
