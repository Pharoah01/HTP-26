import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import WriteAccessWarning from '../../components/admin/WriteAccessWarning.jsx';
import api from '../../api/client.js';
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, ResponsiveContainer, Legend,
} from 'recharts';

const COLORS = ['#6f35ff', '#9b7dff', '#22c55e', '#eab308', '#ef4444', '#06b6d4', '#f97316', '#8b5cf6'];
const STATUS_COLORS = {
  REGISTERED: '#6f35ff',
  CONFIRMED: '#22c55e',
  WAITLISTED: '#eab308',
  RSVP_PENDING: '#f97316',
  RSVP_CONFIRMED: '#06b6d4',
  CANCELLED: '#ef4444',
  REJECTED: '#dc2626',
};

export default function AdminStats() {
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState(null);
  const [events, setEvents] = useState([]);
  const [eventStats, setEventStats] = useState([]);
  const [trend, setTrend] = useState([]);
  const [colleges, setColleges] = useState([]);
  const [userTypes, setUserTypes] = useState([]);
  const [emailStats, setEmailStats] = useState(null);

  useEffect(() => { loadAll(); }, []);

  async function loadAll() {
    setLoading(true);
    try {
      const [overviewRes, eventsRes, analyticsRes] = await Promise.all([
        api.get('/monitor/overview'),
        api.get('/events'),
        api.get('/monitor/analytics'),
      ]);

      const ov = overviewRes.data.data;
      setOverview(ov);
      const evs = eventsRes.data.data.events || [];
      setEvents(evs);

      const analytics = analyticsRes.data.data;
      setColleges((analytics.collegeDistribution || []).slice(0, 10));
      setTrend((analytics.registrationTrend || []).reverse().map(r => ({
        date: new Date(r.day).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        count: r.count,
      })));

      // Build per-event stats
      const statsPromises = evs.map(ev => api.get(`/registrations/capacity/${ev.id}`).catch(() => ({ data: { data: {} } })));
      const statsResults = await Promise.all(statsPromises);
      const evStats = evs.map((ev, i) => ({
        name: ev.name.replace('ZeroX ', '').replace('Wargames ', ''),
        capacity: ev.capacity,
        registered: statsResults[i].data.data.registered || 0,
        confirmed: statsResults[i].data.data.confirmed || 0,
        waitlisted: statsResults[i].data.data.waitlisted || 0,
        total: statsResults[i].data.data.totalRegistered || 0,
      }));
      setEventStats(evStats);

      // User type breakdown
      try {
        const usersRes = await api.get('/admin/users?limit=1');
        // We'll compute from overview totals
      } catch {}

      // Email stats
      try {
        const emailRes = await api.get('/admin/email-logs?limit=1');
        // Use overview data for email counts
      } catch {}

      // Compute user types from overview
      setUserTypes([
        { name: 'Students', value: ov.totals?.users - (ov.totals?.professionals || 0) || ov.totals?.users || 0 },
        { name: 'Professionals', value: ov.totals?.professionals || 0 },
      ]);

    } catch (e) { console.error(e); }
    setLoading(false);
  }

  if (loading) return <div className="skeleton h-96" />;

  return (
    <div className="flex flex-col gap-8 px-2 sm:px-0">
      <Link to="/admin" className="text-xs text-purple-2 hover:text-muted">← Admin</Link>
      <WriteAccessWarning />
      <h1 className="glow-title text-lg sm:text-2xl">Platform Statistics</h1>

      {/* Overview Cards */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <MetricCard label="Total Users" value={overview.totals?.totalUsers || 0} color="text-purple" />
          <MetricCard label="Registrations" value={overview.totals?.confirmedRegistrations || 0} color="text-green-400" />
          <MetricCard label="Teams" value={overview.totals?.teams || 0} color="text-purple-2" />
          <MetricCard label="Present" value={overview.totals?.present || 0} color="text-green-400" />
          <MetricCard label="Incidents" value={overview.totals?.openIncidents || 0} color="text-red-400" />
        </div>
      )}

      {/* Per-Event Registration Pipeline */}
      <section className="card p-4 sm:p-6 flex flex-col gap-4">
        <h2 className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Registrations by Event</h2>
        <div className="w-full h-64 sm:h-80">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={eventStats} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
              <XAxis dataKey="name" tick={{ fill: '#8b7ab8', fontSize: 10 }} />
              <YAxis tick={{ fill: '#8b7ab8', fontSize: 10 }} />
              <Tooltip contentStyle={{ background: '#0a0714', border: '1px solid #2e2350', color: '#f4f0ff', fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 10 }} />
              <Bar dataKey="capacity" fill="#2e2350" name="Capacity" />
              <Bar dataKey="total" fill="#6f35ff" name="Registered" />
              <Bar dataKey="confirmed" fill="#22c55e" name="Confirmed" />
              <Bar dataKey="waitlisted" fill="#eab308" name="Waitlisted" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Registration Trend */}
      {trend.length > 0 && (
        <section className="card p-4 sm:p-6 flex flex-col gap-4">
          <h2 className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Registration Trend (Last 14 Days)</h2>
          <div className="w-full h-56 sm:h-72">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trend} margin={{ top: 10, right: 10, left: 0, bottom: 5 }}>
                <XAxis dataKey="date" tick={{ fill: '#8b7ab8', fontSize: 10 }} />
                <YAxis tick={{ fill: '#8b7ab8', fontSize: 10 }} />
                <Tooltip contentStyle={{ background: '#0a0714', border: '1px solid #2e2350', color: '#f4f0ff', fontSize: 12 }} />
                <Line type="monotone" dataKey="count" stroke="#6f35ff" strokeWidth={2} dot={{ fill: '#9b7dff', r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* College Distribution */}
        {colleges.length > 0 && (
          <section className="card p-4 sm:p-6 flex flex-col gap-4">
            <h2 className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Top Colleges</h2>
            <div className="w-full h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={colleges.map(c => ({ name: (c.college || 'Other').slice(0, 25), count: c.count || 0 }))} layout="vertical" margin={{ top: 5, right: 10, left: 0, bottom: 5 }}>
                  <XAxis type="number" tick={{ fill: '#8b7ab8', fontSize: 10 }} />
                  <YAxis dataKey="name" type="category" width={150} tick={{ fill: '#c6b8e8', fontSize: 9 }} />
                  <Tooltip contentStyle={{ background: '#0a0714', border: '1px solid #2e2350', color: '#f4f0ff', fontSize: 12 }} />
                  <Bar dataKey="count" fill="#9b7dff" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* User Type Pie */}
        <section className="card p-4 sm:p-6 flex flex-col gap-4">
          <h2 className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Participants</h2>
          <div className="w-full h-64 flex items-center justify-center">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie data={userTypes} cx="50%" cy="50%" outerRadius={80} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                  {userTypes.map((_, i) => <Cell key={i} fill={COLORS[i]} />)}
                </Pie>
                <Tooltip contentStyle={{ background: '#0a0714', border: '1px solid #2e2350', color: '#f4f0ff', fontSize: 12 }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Event Pipeline Table */}
      <section className="card p-4 sm:p-6 flex flex-col gap-4">
        <h2 className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Event Pipeline</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-border-accent text-left">
                <th className="p-2 text-purple-2">Event</th>
                <th className="p-2 text-muted">Capacity</th>
                <th className="p-2 text-muted">Registered</th>
                <th className="p-2 text-muted">Confirmed</th>
                <th className="p-2 text-muted">Waitlisted</th>
                <th className="p-2 text-muted">Fill %</th>
              </tr>
            </thead>
            <tbody>
              {eventStats.map((ev, i) => (
                <tr key={i} className="border-b border-border-accent/50">
                  <td className="p-2 text-text">{ev.name}</td>
                  <td className="p-2 text-muted">{ev.capacity}</td>
                  <td className="p-2 text-purple-2">{ev.total}</td>
                  <td className="p-2 text-green-400">{ev.confirmed}</td>
                  <td className="p-2 text-yellow-400">{ev.waitlisted}</td>
                  <td className="p-2">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 h-2 bg-border-accent rounded-full overflow-hidden">
                        <div className="h-full bg-purple" style={{ width: `${Math.min(100, Math.round(ev.total / ev.capacity * 100))}%` }} />
                      </div>
                      <span className="text-muted">{Math.round(ev.total / ev.capacity * 100)}%</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

function MetricCard({ label, value, color }) {
  return (
    <div className="border border-border-accent p-3 text-center">
      <p className={`font-pixel text-lg sm:text-2xl ${color}`}>{value}</p>
      <p className="text-xs text-muted mt-1">{label}</p>
    </div>
  );
}
