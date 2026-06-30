import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import { useAuthStore } from '../../store/authStore.js';
import UserInspector from '../../components/admin/UserInspector.jsx';
import { downloadCsv } from '../../utils/exportCsv.js';

const PAGE_SIZE = 30;
const USER_TYPE_TABS = [
  { value: '', label: 'All' },
  { value: 'STUDENT', label: 'Students' },
  { value: 'PROFESSIONAL', label: 'Professionals' },
];
const ROLE_TABS = [
  { value: '', label: 'All Roles' },
  { value: 'PARTICIPANT', label: 'Participants' },
  { value: 'OWASPHTP26', label: 'Mods' },
  { value: 'ADMIN', label: 'Admin' },
];

export default function AdminUsers() {
  const [users, setUsers]   = useState([]);
  const [total, setTotal]   = useState(0);
  const [search, setSearch] = useState('');
  const [userType, setUserType] = useState('');
  const [role, setRole] = useState('');
  const [page, setPage]     = useState(1);
  const [loading, setLoading] = useState(true);
  const [inspectId, setInspectId] = useState(null);
  const { user: currentUser } = useAuthStore();
  const { error: toastError } = useToast();
  const debounceRef = useRef(null);

  async function load(q = search, p = page, type = userType, r = role) {
    setLoading(true);
    try {
      const params = { search: q || undefined, userType: type || undefined, role: r || undefined, limit: PAGE_SIZE, page: p };
      const res = await adminApi.users(params);
      setUsers(res.data.data.users);
      setTotal(res.data.meta.total);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to load users');
    }
    setLoading(false);
  }

  useEffect(() => { load(search, page, userType, role); }, [page, userType, role]);

  function handleSearch(val) {
    setSearch(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setPage(1); load(val, 1, userType, role); }, 300);
  }

  function handleTabChange(type) {
    setUserType(type);
    setPage(1);
  }

  function handleExport() {
    const rows = users.map((u) => ({
      HTP_ID: u.htpId,
      Name: u.profile?.fullName || '',
      Email: u.email,
      Role: u.role,
      UserType: u.profile?.userType || '',
      Phone: u.profile?.phone || '',
      College: u.profile?.collegeName || '',
      IsActive: u.isActive ? 'Yes' : 'No',
      CreatedAt: u.createdAt ? new Date(u.createdAt).toISOString() : '',
    }));
    downloadCsv(rows, 'users_export');
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="glow-title text-2xl">
          Users <span className="text-muted text-sm font-mono normal-case">({total})</span>
        </h1>
        <div className="flex gap-2 items-center">
          <input
            className="input w-full sm:w-64 text-sm"
            placeholder="Search name / email / HTP-ID..."
            value={search}
            onChange={(e) => handleSearch(e.target.value)}
          />
          {currentUser?.role !== 'ADMIN' && <button type="button" onClick={handleExport} className="btn-secondary text-xs px-3 py-2">Export CSV</button>}
        </div>
      </div>

      {/* User Type Tabs */}
      <div className="flex flex-wrap gap-2">
        {USER_TYPE_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            onClick={() => handleTabChange(tab.value)}
            className={`text-xs px-3 py-2.5 border font-pixel transition-colors ${
              userType === tab.value
                ? 'border-purple text-purple bg-[rgba(111,53,255,0.12)]'
                : 'border-border-accent text-muted hover:border-purple-2 hover:text-text'
            }`}
          >
            {tab.label}
          </button>
        ))}
        <span className="text-muted text-xs">|</span>
        {ROLE_TABS.map((tab) => (
          <button
            key={`role-${tab.value}`}
            type="button"
            onClick={() => { setRole(tab.value); setPage(1); }}
            className={`text-xs px-3 py-2.5 border font-pixel transition-colors ${
              role === tab.value
                ? 'border-green-600 text-green-400 bg-green-900/10'
                : 'border-border-accent text-muted hover:border-purple-2 hover:text-text'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {loading ? <div className="skeleton h-64" /> : (
        <>
          <div className="flex flex-col gap-2">
            {users.map((u) => (
              <div key={u.id} className="card flex flex-col gap-3 cursor-pointer hover:border-purple-2 transition-colors" onClick={() => setInspectId(u.id)}>
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-pixel text-xs">{u.profile?.fullName || u.email}</p>
                    {u.profile?.userType && (
                      <span className={`badge text-xs ${u.profile.userType === 'STUDENT' ? 'badge-purple' : 'badge-yellow'}`}>
                        {u.profile.userType === 'STUDENT' ? 'Student' : 'Professional'}
                      </span>
                    )}
                  </div>
                  <p className="text-muted text-xs break-all">{u.htpId} · {u.email}</p>
                  <p className="text-xs text-purple-2">{u.profile?.collegeName || u.profile?.organization || ''}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`badge text-xs ${u.isActive ? 'badge-green' : 'badge-red'}`}>
                    {u.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <span className="badge text-xs">{u.role === 'SUPER_ADMIN' ? 'ADMIN' : u.role}</span>
                </div>
              </div>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between gap-3">
              <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">
                ← Prev
              </button>
              <span className="text-xs text-muted font-pixel">Page {page} / {totalPages}</span>
              <button type="button" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages} className="btn-secondary text-xs px-3 py-2.5 flex-1 sm:flex-none">
                Next →
              </button>
            </div>
          )}
        </>
      )}

      <UserInspector userId={inspectId} onClose={() => setInspectId(null)} onAction={() => load()} />
    </div>
  );
}
