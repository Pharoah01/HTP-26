import { useEffect, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import { adminApi } from '../../api/index.js';
import { useToast } from '../../hooks/useToast.js';
import UserInspector from '../../components/admin/UserInspector.jsx';

const PAGE_SIZE = 30;

export default function AdminUsers() {
  const [users, setUsers]   = useState([]);
  const [total, setTotal]   = useState(0);
  const [search, setSearch] = useState('');
  const [page, setPage]     = useState(1);
  const [loading, setLoading] = useState(true);
  const [inspectId, setInspectId] = useState(null);
  const { error: toastError } = useToast();
  const debounceRef = useRef(null);

  async function load(q = search, p = page) {
    setLoading(true);
    try {
      const r = await adminApi.users({ search: q || undefined, limit: PAGE_SIZE, page: p });
      setUsers(r.data.data.users);
      setTotal(r.data.meta.total);
    } catch (e) {
      toastError(e.response?.data?.error?.message || 'Failed to load users');
    }
    setLoading(false);
  }

  useEffect(() => { load(search, page); }, [page]);

  function handleSearch(val) {
    setSearch(val);
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => { setPage(1); load(val, 1); }, 300);
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="flex flex-col gap-6">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="glow-title text-2xl">
          Users <span className="text-muted text-sm font-mono normal-case">({total})</span>
        </h1>
        <input
          className="input w-full sm:w-64 text-sm"
          placeholder="Search name / email / HTP-ID..."
          value={search}
          onChange={(e) => handleSearch(e.target.value)}
        />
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
