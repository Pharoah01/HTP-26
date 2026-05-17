import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { qrApi } from '../../api/index.js';
import { useAuthStore } from '../../store/authStore.js';
import { useParticipantStore } from '../../store/participantStore.js';
import QRCode from 'qrcode';

// Render a QR content string to a canvas element
async function renderQr(canvas, content) {
  if (!canvas) return;
  // Use the actual container width — never exceed it, never go below 200px
  const size = Math.min(Math.max(canvas.offsetWidth || 280, 200), 512);
  await QRCode.toCanvas(canvas, content, {
    width: size,
    margin: 3,
    color: { dark: '#000000', light: '#ffffff' },
    errorCorrectionLevel: 'M',
  });
}

function QrCanvas({ token, loading, error }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    if (token && canvasRef.current) {
      renderQr(canvasRef.current, token).catch(() => {});
    }
  }, [token]);

  return (
    <div className="relative w-full border border-border-accent p-2" style={{ background: '#ffffff' }}>
      <span className="frame-corner frame-tl" style={{ borderColor: '#6f35ff' }} />
      <span className="frame-corner frame-tr" style={{ borderColor: '#6f35ff' }} />
      <span className="frame-corner frame-bl" style={{ borderColor: '#6f35ff' }} />
      <span className="frame-corner frame-br" style={{ borderColor: '#6f35ff' }} />
      {loading ? (
        <div className="w-full aspect-square bg-gray-100 animate-pulse" />
      ) : error ? (
        <div className="w-full aspect-square flex flex-col items-center justify-center gap-3 bg-gray-50 p-4">
          <p className="text-red-500 text-xs text-center font-mono">{error}</p>
        </div>
      ) : (
        <canvas ref={canvasRef} className="w-full h-auto block max-w-full" />
      )}
    </div>
  );
}

export default function MyQrPage() {
  const { eventId } = useParams();
  const { user } = useAuthStore();
  const { teams } = useParticipantStore();

  // Individual QR state
  const [indToken, setIndToken] = useState('');
  const [indLoading, setIndLoading] = useState(true);
  const [indError, setIndError] = useState('');
  const [indMeta, setIndMeta] = useState(null);

  // Team QR state
  const [teamToken, setTeamToken] = useState('');
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamError, setTeamError] = useState('');
  const [teamMeta, setTeamMeta] = useState(null); // { teamName, memberCount }

  // Find the team for this event (if any)
  const eventTeam = teams?.find((t) => t.event?.id === eventId || t.eventId === eventId);

  async function loadIndividualQr() {
    setIndLoading(true); setIndError('');
    try {
      const r = await qrApi.getMyQr(eventId);
      const d = r.data.data;
      setIndToken(d.token);
      setIndMeta({ eventName: d.eventName, teamName: d.teamName, expiresAt: d.expiresAt, eventFormat: d.eventFormat });
    } catch (e) {
      setIndError(e.response?.data?.error?.message || 'Failed to load QR ticket');
    } finally {
      setIndLoading(false);
    }
  }

  async function loadTeamQr() {
    if (!eventTeam) return;
    setTeamLoading(true); setTeamError('');
    try {
      const r = await qrApi.getTeamQr(eventTeam.id, eventId);
      const d = r.data.data;
      setTeamToken(d.token);
      setTeamMeta({ teamName: d.teamName, memberCount: d.memberCount, expiresAt: d.expiresAt });
    } catch (e) {
      setTeamError(e.response?.data?.error?.message || 'Failed to load team QR');
    } finally {
      setTeamLoading(false);
    }
  }

  useEffect(() => {
    loadIndividualQr();
  }, [eventId]); // eslint-disable-line

  const isTeamEvent = indMeta?.eventFormat === 'TEAM';
  const eventName = indMeta?.eventName ?? '';
  const teamName = indMeta?.teamName ?? eventTeam?.name ?? '';

  // For team events: auto-load team QR, skip individual
  useEffect(() => {
    if (isTeamEvent && eventTeam && !teamToken) {
      loadTeamQr();
    }
  }, [isTeamEvent, eventTeam]); // eslint-disable-line

  return (
    <div className="flex flex-col gap-5 items-center max-w-xs sm:max-w-sm mx-auto w-full">

      {/* Header */}
      <div className="w-full">
        <Link to="/dashboard" className="text-xs text-purple-2 hover:text-muted">← Dashboard</Link>
        <h1 className="glow-title mt-3 text-xl">QR Ticket</h1>
        {eventName && <p className="text-xs text-muted mt-1">{eventName}</p>}
        <p className="text-muted text-xs mt-0.5 font-pixel">{user?.htpId}</p>
        {teamName && <p className="text-xs text-purple-2 mt-0.5">Team: {teamName}</p>}
      </div>

      {/* For TEAM events: show only team QR — no tabs, no individual */}
      {isTeamEvent && eventTeam ? (
        <div className="w-full flex flex-col items-center gap-4">
          <QrCanvas token={teamToken} loading={teamLoading} error={teamError} />

          {!teamLoading && !teamError && teamMeta && (
            <div className="w-full card flex flex-col items-center gap-2 py-4 px-5">
              <p className="text-xs text-muted text-center">Present this QR at the event entrance</p>
              <p className="font-pixel text-purple-2 text-center" style={{ fontSize: '0.65rem' }}>{teamMeta.teamName}</p>
              <p className="text-xs text-muted text-center">{teamMeta.memberCount} members · OPS marks each individually</p>
            </div>
          )}

          <div className="w-full border border-border-accent bg-surface p-3">
            <p className="text-xs text-muted">Team QR — OPS scans this to load the full roster and confirm attendance for each member individually.</p>
          </div>
        </div>
      ) : (
        /* For INDIVIDUAL events: show individual QR only */
        <div className="w-full flex flex-col items-center gap-4">
          <QrCanvas token={indToken} loading={indLoading} error={indError} />

          {!indLoading && indError && indError.toLowerCase().includes('registration') && (
            <Link to="/events" className="btn-primary text-xs px-4 py-2">Register for Events →</Link>
          )}

          {!indLoading && !indError && (
            <div className="w-full card flex flex-col items-center gap-2 py-4 px-5">
              <p className="text-xs text-muted text-center">Present this QR at the event entrance</p>
              <p className="font-pixel text-purple-2 text-center" style={{ fontSize: '0.65rem' }}>{user?.htpId}</p>
              {user?.profile?.fullName && <p className="text-xs text-muted text-center">{user.profile.fullName}</p>}
              <p className="text-xs text-muted text-center">Individual ticket · scan at entry desk</p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
