import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { certificatesApi } from '../../api/index.js';

export default function CertificatesPage() {
  const [certs, setCerts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    certificatesApi.mine().then((r) => setCerts(r.data.data.certificates)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="flex flex-col gap-6">
      <Link to="/dashboard" className="text-xs text-purple-2 hover:text-muted">← Dashboard</Link>
      <div>
        <p className="kicker">Achievements</p>
        <h1 className="glow-title mt-2 text-2xl">My Certificates</h1>
      </div>

      {/* Delivery notice — always shown */}
      <div className="card border-purple flex flex-col gap-2 relative overflow-hidden">
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <p className="font-pixel text-xs text-purple-2 uppercase tracking-widest">Certificate Delivery</p>
        <p className="text-sm text-muted leading-relaxed">
          Certificates are issued <span className="text-text">5 days after each event concludes</span> and
          delivered directly to your registered email address.
        </p>
        <p className="text-xs text-muted">
          Ensure your profile email is correct. Check your spam folder if you don't receive it within 7 days.
        </p>
      </div>

      {loading ? <div className="skeleton h-32" /> : certs.length === 0 ? (
        <div className="card p-8 text-center flex flex-col gap-3 items-center">
          <p className="font-pixel text-xs text-muted uppercase tracking-widest">No Certificates Yet</p>
          <p className="text-muted text-sm">Attend events to earn certificates. They'll appear here once issued.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {certs.map((c) => (
            <div key={c.id} className="card flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <p className="font-pixel text-xs">{c.event.name}</p>
                <p className="text-muted text-xs font-mono">{c.certNumber}</p>
                {c.generatedAt && (
                  <p className="text-xs text-purple-2">{new Date(c.generatedAt).toLocaleDateString('en-IN')}</p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <span className={`badge text-xs ${c.status === 'ISSUED' ? 'badge-green' : c.status === 'REVOKED' ? 'badge-red' : 'badge-yellow'}`}>
                  {c.status}
                </span>
                {/* fileUrl intentionally not shown — certificates are emailed */}
                {c.status !== 'ISSUED' && (
                  <span className="text-xs text-muted">Pending email delivery</span>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
