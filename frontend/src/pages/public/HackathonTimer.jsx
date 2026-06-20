import { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import api from '../../api/client.js';

// Full-screen 24-hour hackathon timer for projector display
// URL: /hackathon-timer?start=2026-07-09T08:00:00+05:30
// Or manually controlled with Start button

export default function HackathonTimer() {
  const [searchParams] = useSearchParams();
  const [timeLeft, setTimeLeft] = useState(24 * 60 * 60); // 24 hours in seconds
  const [running, setRunning] = useState(false);
  const [startTime, setStartTime] = useState(null);
  const [stats, setStats] = useState({ teams: 0, participants: 0 });
  const [announcement, setAnnouncement] = useState('');
  const [sponsors, setSponsors] = useState([]);
  const intervalRef = useRef(null);
  const announcementRef = useRef(null);

  // Load sponsors
  useEffect(() => {
    api.get('/sponsors').then(r => {
      setSponsors((r.data.data.sponsors || []).filter(s => s.isActive && s.logoUrl));
    }).catch(() => {});
  }, []);

  // Load live stats (teams + participants for hackathon)
  useEffect(() => {
    async function loadStats() {
      try {
        const eventsRes = await api.get('/events');
        const hackathon = (eventsRes.data.data.events || []).find(e => e.day === 'DAY5');
        if (!hackathon) return;

        // Get team count from monitor endpoint
        const teamsRes = await api.get(`/monitor/teams?eventId=${hackathon.id}&limit=1`);
        const teamCount = teamsRes.data.meta?.total || 0;

        // Get participant count from capacity
        const capacityRes = await api.get(`/registrations/capacity/${hackathon.id}`);
        const participantCount = capacityRes.data.data?.totalRegistered || 0;

        setStats({ teams: teamCount, participants: participantCount });
      } catch { /* ignore */ }
    }
    loadStats();
    const statsInterval = setInterval(loadStats, 30000);
    return () => clearInterval(statsInterval);
  }, []);

  // Poll for announcements (simple: fetch from a Redis-backed endpoint)
  useEffect(() => {
    async function pollAnnouncement() {
      try {
        const r = await api.get('/platform/announcement');
        const msg = r.data.data?.message || '';
        if (msg !== announcement) setAnnouncement(msg);
      } catch { /* ignore */ }
    }
    pollAnnouncement();
    announcementRef.current = setInterval(pollAnnouncement, 5000);
    return () => clearInterval(announcementRef.current);
  }, [announcement]);

  // Auto-start if ?start= param is provided
  useEffect(() => {
    const startParam = searchParams.get('start');
    if (startParam) {
      const target = new Date(startParam);
      if (!isNaN(target.getTime())) {
        setStartTime(target);
        setRunning(true);
      }
    }
  }, [searchParams]);

  // Timer logic
  useEffect(() => {
    if (!running) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      if (startTime) {
        // Calculate from start time (24hr from start)
        const elapsed = Math.floor((Date.now() - startTime.getTime()) / 1000);
        const remaining = Math.max(0, 24 * 60 * 60 - elapsed);
        setTimeLeft(remaining);
        if (remaining <= 0) {
          setRunning(false);
          clearInterval(intervalRef.current);
        }
      } else {
        // Manual countdown
        setTimeLeft(prev => {
          if (prev <= 0) { setRunning(false); return 0; }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(intervalRef.current);
  }, [running, startTime]);

  function handleStart() {
    setStartTime(new Date());
    setRunning(true);
  }

  function handlePause() {
    setRunning(false);
  }

  function handleReset() {
    setRunning(false);
    setStartTime(null);
    setTimeLeft(24 * 60 * 60);
  }

  const hours = Math.floor(timeLeft / 3600);
  const minutes = Math.floor((timeLeft % 3600) / 60);
  const seconds = timeLeft % 60;

  const isUrgent = timeLeft <= 3600; // last hour
  const isCritical = timeLeft <= 600; // last 10 min
  const isFinished = timeLeft <= 0;

  return (
    <div className="fixed inset-0 bg-[#0a0714] flex flex-col overflow-hidden select-none cursor-default" style={{ fontFamily: "'Courier New', monospace" }}>

      {/* Announcement bar */}
      {announcement && (
        <div className="w-full bg-purple/20 border-b border-purple/40 py-2 px-4 text-center">
          <p className="text-sm text-purple-2 font-pixel uppercase tracking-widest animate-pulse">{announcement}</p>
        </div>
      )}

      {/* Header */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 px-4 sm:px-12 pt-4 sm:pt-8">
        <div className="flex items-center gap-3">
          <img src="/planet_logo.png?v=2" alt="HTP" className="h-8 sm:h-14 object-contain" />
          <div>
            <h1 className="font-pixel text-purple-2 text-xs sm:text-lg uppercase tracking-widest">ZeroX Hackathon</h1>
            <p className="text-muted text-xs hidden sm:block">Hack The Planet 2026</p>
          </div>
        </div>
        <div className="flex items-center gap-4 sm:gap-6 text-center">
          <div>
            <p className="font-pixel text-lg sm:text-3xl text-purple">{stats.teams}</p>
            <p className="text-[0.6rem] sm:text-xs text-muted uppercase tracking-widest">Teams</p>
          </div>
          <div>
            <p className="font-pixel text-lg sm:text-3xl text-purple-2">{stats.participants}</p>
            <p className="text-[0.6rem] sm:text-xs text-muted uppercase tracking-widest">Participants</p>
          </div>
        </div>
      </div>

      {/* Timer — center */}
      <div className="flex-1 flex flex-col items-center justify-center gap-6">
        {isFinished ? (
          <div className="text-center px-4">
            <p className="font-pixel text-3xl sm:text-7xl text-red-400 animate-pulse">TIME'S UP</p>
            <p className="text-muted text-xs sm:text-sm mt-4">Submissions closed.</p>
          </div>
        ) : (
          <>
            <p className="text-muted text-[0.6rem] sm:text-sm uppercase tracking-[0.3em]">Time Remaining</p>
            <div className={`font-pixel tracking-[0.05em] sm:tracking-[0.1em] ${isCritical ? 'text-red-400 animate-pulse' : isUrgent ? 'text-yellow-400' : 'text-text'}`}
              style={{ fontSize: 'clamp(2.5rem, 15vw, 12rem)' }}>
              {String(hours).padStart(2, '0')}:{String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
            </div>
            {isUrgent && !isCritical && <p className="text-yellow-400 text-sm font-pixel">Final Hour</p>}
            {isCritical && <p className="text-red-400 text-sm font-pixel animate-pulse">Final Minutes</p>}
          </>
        )}

        {/* Controls — only show if no URL start param (manual mode) */}
        {!searchParams.get('start') && (
          <div className="flex gap-3 mt-4">
            {!running && timeLeft === 24 * 60 * 60 && (
              <button onClick={handleStart} className="btn-primary text-xs px-6 py-3">Start Timer</button>
            )}
            {running && (
              <button onClick={handlePause} className="btn-secondary text-xs px-6 py-3">Pause</button>
            )}
            {!running && timeLeft < 24 * 60 * 60 && timeLeft > 0 && (
              <>
                <button onClick={() => { setStartTime(new Date(Date.now() - (24*60*60 - timeLeft) * 1000)); setRunning(true); }} className="btn-primary text-xs px-6 py-3">Resume</button>
                <button onClick={handleReset} className="btn-secondary text-xs px-6 py-3">Reset</button>
              </>
            )}
            {isFinished && (
              <button onClick={handleReset} className="btn-secondary text-xs px-6 py-3">Reset</button>
            )}
          </div>
        )}
      </div>

      {/* Sponsor logos — bottom marquee */}
      {sponsors.length > 0 && (
        <div className="w-full border-t border-border-accent py-5 overflow-hidden">
          <div className="flex items-center gap-12 marquee-left" style={{ animationDuration: '60s' }}>
            {[...sponsors, ...sponsors, ...sponsors].map((s, i) => (
              <img key={i} src={s.logoUrl} alt={s.name} className="h-8 sm:h-10 max-w-[120px] object-contain opacity-60 shrink-0" draggable="false" />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
