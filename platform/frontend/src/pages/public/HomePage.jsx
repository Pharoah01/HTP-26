import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { eventsApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';

const FEST_START = '2026-06-22T09:30:00+05:30';

function useCountdown(target) {
  const [diff, setDiff] = useState(new Date(target) - Date.now());
  useEffect(() => {
    const id = setInterval(() => setDiff(new Date(target) - Date.now()), 1000);
    return () => clearInterval(id);
  }, [target]);
  const s = Math.max(0, Math.floor(diff / 1000));
  return {
    days: String(Math.floor(s / 86400)).padStart(2, '0'),
    hours: String(Math.floor((s % 86400) / 3600)).padStart(2, '0'),
    minutes: String(Math.floor((s % 3600) / 60)).padStart(2, '0'),
    seconds: String(s % 60).padStart(2, '0'),
  };
}

const istNow = () => new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
}).format(Date.now());

export default function HomePage() {
  const cd = useCountdown(FEST_START);
  const { user } = useAuthStore();
  const [events, setEvents] = useState([]);
  const [nowStr, setNowStr] = useState(istNow());

  useEffect(() => {
    eventsApi.list().then((r) => setEvents(r.data.data.events.slice(0, 3))).catch(() => {});
    const id = setInterval(() => setNowStr(istNow()), 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="flex flex-col gap-6 sm:gap-8 md:gap-10">

      {/* Hero */}
      <section className="card scanline relative min-h-[240px] sm:min-h-[280px] flex flex-col justify-center gap-3 sm:gap-4 p-4 sm:p-6 md:p-8">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <p className="kicker">OWASP Student Chapter Presents</p>
        <h1 className="glow-title text-xl sm:text-2xl md:text-3xl">Hack The Planet</h1>
        <p className="text-muted max-w-xl text-xs sm:text-sm leading-relaxed">
          OWASP SIST presents - HACKTHEPLANET, 5-day cyber events: Expert Talk, Masterclass, CSS Battle, CTF, and 24-Hour Hackathon.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 mt-2">
          <Link to="/events" className="btn-primary text-xs w-full sm:w-auto text-center">Open Event Directory</Link>
          <Link to="/contact" className="btn-secondary text-xs w-full sm:w-auto text-center">Contact Team</Link>
        </div>
      </section>

      {/* What is it */}
      <section className="flex flex-col gap-4">
        <div>
          <p className="kicker">What is Hack The Planet?</p>
          <h2 className="mt-1">Built for serious builders</h2>
          <p className="text-muted text-sm mt-2 max-w-2xl leading-relaxed">
            Compete in real-event environments with structured rounds, practical challenges, and clear progression across all tracks.
          </p>
        </div>
        <div className="card border-border-accent flex flex-col gap-2 p-5 max-w-lg">
          <p className="font-pixel text-purple text-sm">01 / 02</p>
          <h3 className="text-sm">Track Engine</h3>
          <p className="text-muted text-xs">Gaming, coding, frontend and cybersecurity tracks with dedicated scoring.</p>
        </div>
      </section>

      {/* Countdown */}
      <section className="card relative overflow-hidden flex flex-col gap-4 p-4 sm:p-6">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div>
          <h2>Live Countdown</h2>
          <p className="text-muted text-xs mt-1">Current: {nowStr}</p>
          <p className="text-muted text-xs">Target: June 22, 2026 | 09:30 AM IST</p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[['Days', cd.days], ['Hours', cd.hours], ['Minutes', cd.minutes], ['Seconds', cd.seconds]].map(([label, val]) => (
            <div key={label} className="border border-border-accent bg-bg p-4 text-center">
              <p className="font-pixel text-purple text-xl md:text-2xl">{val}</p>
              <p className="text-muted text-xs mt-2 uppercase tracking-widest">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Events preview */}
      {events.length > 0 && (
        <section className="flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2>Events</h2>
            <Link to="/events" className="text-xs text-purple-2 hover:text-muted uppercase tracking-widest">View All →</Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
            {events.map((ev) => (
              <Link key={ev.id} to={`/events/${ev.id}`} className="card tile flex flex-col gap-2 cursor-pointer overflow-hidden">
                {ev.posterUrl
                  ? <img src={ev.posterUrl} alt={ev.name} className="w-full h-32 sm:h-40 object-cover" />
                  : <div className="w-full h-32 sm:h-40 bg-surface flex items-center justify-center"><span className="font-pixel text-xs text-muted">{ev.day}</span></div>
                }
                <span className="badge-purple text-xs w-fit">{ev.day}</span>
                <h3 className="text-sm truncate">{ev.name}</h3>
                <p className="text-muted text-xs truncate">{ev.venue}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* CTA — changes based on auth state */}
      <section className="card relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 p-4 sm:p-6 md:p-8">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        {user ? (
          <>
            <div>
              <p className="kicker">Welcome back, {user.profile?.fullName?.split(' ')[0] || user.htpId}</p>
              <h2 className="mt-1">Register for Events</h2>
              <p className="text-muted text-sm mt-1">Browse open events and secure your spot.</p>
            </div>
            <Link to="/events" className="btn-primary text-xs whitespace-nowrap w-full sm:w-auto text-center">
              Browse Events →
            </Link>
          </>
        ) : (
          <>
            <div>
              <p className="kicker">Get Early Access</p>
              <h2 className="mt-1">Register your team now</h2>
              <p className="text-muted text-sm mt-1">Login with Google to register for events and get schedule updates.</p>
            </div>
            <a href={`${import.meta.env.VITE_API_URL || '/api/v1'}/auth/google`} className="btn-primary text-xs whitespace-nowrap w-full sm:w-auto text-center">
              Login with Google
            </a>
          </>
        )}
      </section>

    </div>
  );
}
