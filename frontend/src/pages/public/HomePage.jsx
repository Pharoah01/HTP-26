import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore.js';
import EventTimeline from '../../components/events/EventTimeline.jsx';

const FEST_START = '2026-07-04T09:00:00+05:30';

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

const istFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true,
});
const istNow = () => istFormatter.format(Date.now());

export default function HomePage() {
  const cd = useCountdown(FEST_START);
  const { user } = useAuthStore();
  const [nowStr, setNowStr] = useState(() => istNow());

  useEffect(() => {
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
          5-day cybersecurity event series by OWASP SIST: Expert Talk, Masterclass, CSS Battle, Wargames CTF, and ZeroX Hackathon.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 mt-2">
          <Link to="/events" className="btn-primary text-xs w-full sm:w-auto text-center">View Events</Link>
          <Link to="/contact" className="btn-secondary text-xs w-full sm:w-auto text-center">Contact</Link>
        </div>
      </section>

      {/* Event Poster */}
      <section className="border border-border-accent overflow-hidden rounded-sm">
        <img
          src="/htp-poster.jpeg"
          alt="Hack The Planet 2026 — 5 Day Cybersecurity Event"
          className="w-full h-auto object-cover"
          draggable="false"
        />
      </section>

      {/* Countdown */}
      <section className="card relative overflow-hidden flex flex-col gap-4 p-4 sm:p-6">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div>
          <h2>Live Countdown</h2>
          <p className="text-muted text-xs mt-1">Current: {nowStr}</p>
          <p className="text-muted text-xs">Target: July 4, 2026 | 09:00 AM IST</p>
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

      {/* How It Works */}
      <section className="card relative overflow-hidden p-4 sm:p-6 md:p-8">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        <div className="flex flex-col gap-5">
          <div className="text-center">
            <p className="kicker">New Here?</p>
            <h2 className="mt-1">How It Works</h2>
            <p className="text-muted text-xs sm:text-sm mt-2">Sign up to event day in 5 steps.</p>
          </div>

          {/* Steps */}
          <div className="relative">
            {/* Connector line — desktop/tablet */}
            <div className="hidden md:block absolute top-8 left-[10%] right-[10%] h-px border-t border-dashed border-purple/40 pointer-events-none" />

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 md:gap-3">
              {[
                { step: '01', title: 'Sign In', desc: 'Login with Google.' },
                { step: '02', title: 'Profile', desc: 'Name, college, phone.' },
                { step: '03', title: 'Register', desc: 'Pick events, form a team.' },
                { step: '04', title: 'QR Ticket', desc: 'Generated after approval.' },
                { step: '05', title: 'Show Up', desc: 'QR scan at venue.' },
              ].map((item, i) => (
                <div key={i} className="flex flex-col items-center text-center gap-2 p-4 md:p-3 border border-border-accent bg-[rgba(14,10,30,0.6)] hover:border-purple-2 hover:bg-[rgba(111,53,255,0.04)] transition-all group relative">
                  {/* Number circle */}
                  <div className="w-10 h-10 md:w-9 md:h-9 rounded-full border-2 border-purple bg-bg flex items-center justify-center shrink-0 group-hover:border-purple-2 group-hover:bg-[rgba(111,53,255,0.12)] group-hover:scale-110 transition-all relative z-10">
                    <span className="font-pixel text-purple text-xs group-hover:text-purple-2 transition-colors">{item.step}</span>
                  </div>
                  {/* Text */}
                  <p className="font-pixel text-xs text-text uppercase tracking-wide mt-1">{item.title}</p>
                  <p className="text-muted text-xs leading-relaxed">{item.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Event Timeline */}
      <EventTimeline />

      {/* CTA — changes based on auth state */}
      <section className="card relative overflow-hidden flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 p-4 sm:p-6 md:p-8">
        <span className="frame-corner frame-tl" /><span className="frame-corner frame-tr" />
        <span className="frame-corner frame-bl" /><span className="frame-corner frame-br" />
        {user ? (
          <>
            <div>
              <p className="kicker">Welcome back, {user.profile?.fullName?.split(' ')[0] || user.htpId}</p>
              <h2 className="mt-1">Register for Events</h2>
              <p className="text-muted text-sm mt-1">Browse events and secure your spot.</p>
            </div>
            <Link to="/events" className="btn-primary text-xs whitespace-nowrap w-full sm:w-auto text-center">
              Browse Events →
            </Link>
          </>
        ) : (
          <>
            <div>
              <p className="kicker">Get Early Access</p>
              <h2 className="mt-1">Join Hack The Planet 2026</h2>
              <p className="text-muted text-sm mt-1">Login with Google to register for events and get your QR ticket.</p>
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
