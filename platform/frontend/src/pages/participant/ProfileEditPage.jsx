import { useEffect, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { profileApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';
import CyberSelect from '../../components/ui/CyberSelect.jsx';

const YEAR_OPTIONS = [
  { value: 'YEAR_I',   label: 'I Year'   },
  { value: 'YEAR_II',  label: 'II Year'  },
  { value: 'YEAR_III', label: 'III Year' },
  { value: 'YEAR_IV',  label: 'IV Year'  },
];

export default function ProfileEditPage() {
  const { user, setUser } = useAuthStore();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    phone: '', city: '', yearOfStudy: '',
    department: '', collegeName: '', designation: '', organization: '',
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    profileApi.get().then((r) => {
      const p = r.data.data.user.profile;
      setForm({
        phone:        p?.phone        || '',
        city:         p?.city         || '',
        yearOfStudy:  p?.yearOfStudy  || '',
        department:   p?.department   || '',
        collegeName:  p?.collegeName  || '',
        designation:  p?.designation  || '',
        organization: p?.organization || '',
      });
    });
  }, []);

  const isStudent = user?.profile?.userType !== 'PROFESSIONAL';

  function validate() {
    if (!form.phone.trim())  return 'Phone number is required';
    if (!form.city.trim())   return 'City is required';
    if (isStudent) {
      if (!form.collegeName.trim()) return 'College name is required';
      if (!form.department.trim())  return 'Department is required';
      if (!form.yearOfStudy)        return 'Year of study is required';
    } else {
      if (!form.designation.trim())  return 'Designation is required';
      if (!form.organization.trim()) return 'Organization is required';
    }
    return null;
  }

  async function handleSubmit(e) {
    e.preventDefault();
    const validationError = validate();
    if (validationError) { setError(validationError); return; }

    setSaving(true); setError(''); setSuccess(false);
    try {
      const payload = isStudent
        ? { phone: form.phone.trim(), city: form.city.trim(), collegeName: form.collegeName.trim(), department: form.department.trim(), yearOfStudy: form.yearOfStudy }
        : { phone: form.phone.trim(), city: form.city.trim(), designation: form.designation.trim(), organization: form.organization.trim() };

      await profileApi.update(payload);
      const r = await profileApi.get();
      setUser({ ...user, profile: r.data.data.user.profile });
      setSuccess(true);
      setTimeout(() => navigate('/dashboard'), 1200);
    } catch (e) {
      setError(e.response?.data?.error?.message || 'Failed to save');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="max-w-md mx-auto px-3 sm:px-4 md:px-0 flex flex-col gap-6">
      <Link to="/dashboard" className="text-xs text-purple-2 hover:text-muted">← Dashboard</Link>
      <div>
        <p className="kicker">Account</p>
        <h1 className="glow-title mt-1 text-2xl">Edit Profile</h1>
      </div>

      {/* Read-only identity */}
      <div className="card flex flex-col gap-2 p-4">
        <p className="text-xs text-purple-2 uppercase tracking-widest">Identity (read-only)</p>
        <p className="text-xs text-muted">Email: <span className="text-text">{user?.email}</span></p>
        <p className="text-xs text-muted">HTP-ID: <span className="font-pixel text-purple-2">{user?.htpId}</span></p>
        <p className="text-xs text-muted">Name: <span className="text-text">{user?.profile?.fullName}</span></p>
      </div>

      <form onSubmit={handleSubmit} className="flex flex-col gap-4">

        <Field label="Phone *">
          <input
            className="input text-sm"
            value={form.phone}
            onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value.replace(/[^0-9]/g, '').slice(0, 10) }))}
            placeholder="10-digit mobile"
            maxLength={10}
            inputMode="numeric"
            required
          />
        </Field>

        <Field label="City *">
          <input
            className="input text-sm"
            value={form.city}
            onChange={(e) => setForm((f) => ({ ...f, city: e.target.value }))}
            placeholder="Chennai"
            maxLength={100}
            required
          />
        </Field>

        {isStudent ? (
          <>
            <Field label="College Name *">
              <input
                className="input text-sm"
                value={form.collegeName}
                onChange={(e) => setForm((f) => ({ ...f, collegeName: e.target.value }))}
                placeholder="Sathyabama Institute of Science and Technology"
                maxLength={150}
                required
              />
            </Field>
            <Field label="Department *">
              <input
                className="input text-sm"
                value={form.department}
                onChange={(e) => setForm((f) => ({ ...f, department: e.target.value }))}
                placeholder="B.E CSE"
                maxLength={100}
                required
              />
            </Field>
            <Field label="Year of Study *">
              <CyberSelect
                value={form.yearOfStudy}
                onChange={(v) => setForm((f) => ({ ...f, yearOfStudy: v }))}
                options={YEAR_OPTIONS}
                placeholder="Select year"
              />
            </Field>
          </>
        ) : (
          <>
            <Field label="Designation *">
              <input
                className="input text-sm"
                value={form.designation}
                onChange={(e) => setForm((f) => ({ ...f, designation: e.target.value }))}
                placeholder="Software Engineer"
                maxLength={100}
                required
              />
            </Field>
            <Field label="Organization *">
              <input
                className="input text-sm"
                value={form.organization}
                onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                placeholder="Company / Institution"
                maxLength={150}
                required
              />
            </Field>
          </>
        )}

        {error   && <p className="text-red-400 text-xs">{error}</p>}
        {success && <p className="text-green-400 text-xs">✓ Saved! Redirecting...</p>}

        <div className="flex flex-col sm:flex-row gap-3">
          <button type="submit" disabled={saving} className="btn-primary text-xs px-6 py-3 w-full sm:w-auto">
            {saving ? '...' : 'Save Changes'}
          </button>
          <button type="button" onClick={() => navigate('/dashboard')} className="btn-secondary text-xs px-4 py-3 w-full sm:w-auto">
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}

function Field({ label, children }) {
  return (
    <div className="flex flex-col gap-1">
      <label className="text-xs text-purple-2 uppercase tracking-widest">{label}</label>
      {children}
    </div>
  );
}
