import { useEffect, useState } from 'react';
import SponsorMarquee from '../../components/sponsors/SponsorMarquee.jsx';
import api from '../../api/client.js';

export default function SponsorsPage() {
  const [sponsors, setSponsors] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/sponsors')
      .then((r) => setSponsors(r.data.data.sponsors || []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const titleSponsor = sponsors.find((s) => s.tier === 'title');
  const platinumSponsor = sponsors.find((s) => s.tier === 'platinum');
  const voucherSponsor = sponsors.find((s) => s.tier === 'voucher');
  const allForMarquee = sponsors.map((s) => ({ name: s.name, logoUrl: s.logoUrl }));

  if (loading) return <div className="skeleton h-96" />;

  return (
    <div className="flex flex-col gap-8 sm:gap-10 md:gap-12">

      {/* Hero */}
      <section className="card scanline relative flex flex-col items-center justify-center gap-4 p-6 sm:p-8 md:p-12 text-center">
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <span className="frame-corner frame-bl" aria-hidden="true" />
        <span className="frame-corner frame-br" aria-hidden="true" />
        <p className="kicker">Hack The Planet 2026</p>
        <h1 className="glow-title text-xl sm:text-2xl md:text-3xl">Our Sponsors</h1>
        <p className="text-muted text-xs sm:text-sm max-w-lg leading-relaxed">
          The organisations behind Hack The Planet 2026.
        </p>
      </section>

      {/* Scrolling sponsor strip */}
      {allForMarquee.length > 0 && (
        <section className="flex flex-col gap-2">
          <div className="flex items-center gap-3 mb-2">
            <div className="flex-1 h-px bg-border-accent" />
            <p className="font-pixel text-purple-2 uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.55rem' }}>
              Powered By
            </p>
            <div className="flex-1 h-px bg-border-accent" />
          </div>
          <div className="border-y border-border-accent py-5" style={{ background: 'rgba(18,12,36,0.6)' }}>
            <SponsorMarquee sponsors={allForMarquee} direction="left" speed={50} />
          </div>
        </section>
      )}

      {/* Title Sponsor */}
      {titleSponsor && (
        <SponsorCard sponsor={titleSponsor} tier="Title Sponsor" accent="purple" glow="0 0 60px rgba(111,53,255,0.2)" />
      )}

      {/* Platinum Sponsor */}
      {platinumSponsor && (
        <SponsorCard sponsor={platinumSponsor} tier="Platinum Sponsor" accent="purple-2" glow="0 0 30px rgba(155,125,255,0.08)" />
      )}

      {/* Gold Sponsors */}
      {sponsors.filter((s) => s.tier === 'gold').map((s) => (
        <SponsorCard key={s.id} sponsor={s} tier="Gold Sponsor" accent="yellow-400" glow="0 0 30px rgba(250,204,21,0.08)" />
      ))}

      {/* Silver Sponsors */}
      {sponsors.filter((s) => s.tier === 'silver').map((s) => (
        <SponsorCard key={s.id} sponsor={s} tier="Silver Sponsor" accent="muted" glow="0 0 30px rgba(198,184,232,0.08)" />
      ))}

      {/* Voucher Sponsor */}
      {voucherSponsor && (
        <SponsorCard sponsor={voucherSponsor} tier="Voucher Sponsor" accent="green-400" glow="0 0 30px rgba(74,222,128,0.08)" />
      )}

      {/* Community Partners */}
      {sponsors.filter((s) => s.tier === 'community').map((s) => (
        <SponsorCard key={s.id} sponsor={s} tier="Community Partner" accent="sky-300" glow="0 0 30px rgba(125,211,252,0.08)" />
      ))}

      {/* Sponsors Appreciation CTA */}
      <section className="card relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 p-5 sm:p-6 md:p-8 border-border-accent">
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <span className="frame-corner frame-bl" aria-hidden="true" />
        <span className="frame-corner frame-br" aria-hidden="true" />

        <div className="flex flex-col gap-2">
          <p className="kicker">Our Partners</p>

          <h2 className="mt-1 text-base sm:text-lg">
            Thanking Our Sponsors
          </h2>

          <p className="text-muted text-xs sm:text-sm leading-relaxed text-justify max-w-md">
            We sincerely thank our sponsors and community partners for supporting{' '}
            <span className="text-text font-bold">Hack The Planet</span> and helping us
            empower students, cybersecurity enthusiasts, and innovators.
          </p>

          <div className="flex flex-wrap gap-3 sm:gap-4 mt-2 text-xs text-muted">
            {['Community Support', 'Financial Sponsors', 'Voucher Sponsors'].map((b) => (
              <span key={b} className="flex items-center gap-1.5">
                <span className="text-purple">+</span> {b}
              </span>
            ))}
          </div>
        </div>

        <div className="btn-primary text-xs whitespace-nowrap px-5 py-3 shrink-0 w-full sm:w-auto text-center cursor-default">
          THANK YOU
        </div>
      </section>
    </div>
  );
}

function SponsorCard({ sponsor, tier, accent, glow }) {
  const isComingSoon = !sponsor.logoUrl;

  return (
    <section className="flex flex-col gap-4 sm:gap-5">
      <div className="flex items-center gap-3">
        <div className="flex-1 h-px bg-border-accent" />
        <p className={`font-pixel text-${accent} uppercase tracking-widest whitespace-nowrap`} style={{ fontSize: '0.6rem' }}>
          {tier}
        </p>
        <div className="flex-1 h-px bg-border-accent" />
      </div>

      {isComingSoon ? (
        <div className="card relative flex flex-col items-center justify-center gap-4 p-6 sm:p-8 md:p-10 border-border-accent border-dashed"
          style={{ boxShadow: glow }}>
          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-dashed border-purple/40 flex items-center justify-center">
            <span className="font-pixel text-purple/60 text-lg sm:text-xl">?</span>
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            <span className={`badge text-xs border-${accent} text-${accent} w-fit`}>{tier}</span>
            <h2 className="text-base sm:text-lg text-purple-2/70">Coming Soon</h2>
            <p className="text-muted text-xs sm:text-sm leading-relaxed max-w-sm">{sponsor.description}</p>
          </div>
        </div>
      ) : (
        <div className="card relative flex flex-col sm:flex-row items-center gap-5 sm:gap-6 p-5 sm:p-8 border-border-accent group"
          style={{ boxShadow: glow }}>
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />

          {/* Logo */}
          <div className="flex items-center justify-center w-full sm:w-52 h-20 sm:h-24 border border-border-accent bg-white/5 shrink-0 p-3 rounded-sm">
            <img
              src={sponsor.logoUrl}
              alt={sponsor.name}
              draggable="false"
              className="max-h-14 sm:max-h-16 max-w-[160px] object-contain brightness-0 invert transition-all duration-300 group-hover:brightness-100 group-hover:invert-0"
            />
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2 flex-1 text-center sm:text-left">
            <span className={`badge text-xs w-fit mx-auto sm:mx-0 border-${accent}/60 text-${accent}`}>{tier}</span>
            <h2 className="text-base sm:text-lg text-purple-2">{sponsor.name}</h2>
            {sponsor.description && (
              <p className="text-muted text-xs sm:text-sm leading-relaxed">{sponsor.description}</p>
            )}
            {sponsor.tagline && (
              <p className="font-pixel text-muted uppercase tracking-widest" style={{ fontSize: '0.5rem' }}>{sponsor.tagline}</p>
            )}
            {sponsor.website && (
              <a href={sponsor.website} target="_blank" rel="noopener noreferrer"
                className={`text-xs text-${accent} hover:opacity-80 transition-opacity w-fit mx-auto sm:mx-0`}>
                Visit Website
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
