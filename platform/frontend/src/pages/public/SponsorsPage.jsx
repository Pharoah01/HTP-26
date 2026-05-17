import SponsorMarquee from '../../components/sponsors/SponsorMarquee.jsx';

// ── Actual sponsors — update logoUrl when assets are available ────────────────
const TITLE_SPONSOR = {
  name: 'Title Sponsor',
  tagline: 'Presenting Sponsor · HTP 2026',
  logoUrl: null,
};

const PLATINUM_SPONSOR = {
  name: 'Platinum Partner',
  tagline: 'Platinum Sponsor · HTP 2026',
  logoUrl: null,
};

// All 4 sponsors for the marquee strip
const ALL_SPONSORS = [
  TITLE_SPONSOR,
  PLATINUM_SPONSOR,
  { name: 'Community Partner', logoUrl: null },
  { name: 'Tech Partner',      logoUrl: null },
];

export default function SponsorsPage() {
  return (
    <div className="flex flex-col gap-12">

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="card scanline relative flex flex-col items-center justify-center gap-4 p-8 sm:p-12 text-center">
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <span className="frame-corner frame-bl" aria-hidden="true" />
        <span className="frame-corner frame-br" aria-hidden="true" />
        <p className="kicker">Hack The Planet 2026</p>
        <h1 className="glow-title">Our Sponsors</h1>
        <p className="text-muted text-sm max-w-lg leading-relaxed">
          These organisations power the next generation of cybersecurity talent.
          Their support makes Hack The Planet possible.
        </p>
      </section>

      {/* ── Scrolling sponsor strip ───────────────────────────────────────── */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-purple-2 uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.55rem' }}>
            Powered By
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>
        {/* Single smooth strip — like the reference image */}
        <div className="border-y border-border-accent py-5"
          style={{ background: 'rgba(18,12,36,0.6)' }}>
          <SponsorMarquee sponsors={ALL_SPONSORS} direction="left" speed={50} />
        </div>
      </section>

      {/* ── Title Sponsor — full spotlight ───────────────────────────────── */}
      <section className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-purple uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.6rem' }}>
            ✦ Title Sponsor ✦
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>

        <div
          className="card scanline relative flex flex-col sm:flex-row items-center justify-between gap-8 p-8 sm:p-12 border-purple"
          style={{ boxShadow: '0 0 60px rgba(111,53,255,0.2), inset 0 0 0 1px rgba(111,53,255,0.15)' }}
        >
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />

          {/* Logo / placeholder */}
          <div className="flex items-center justify-center w-full sm:w-64 h-28 border border-purple bg-[rgba(111,53,255,0.06)] shrink-0">
            {TITLE_SPONSOR.logoUrl ? (
              <img src={TITLE_SPONSOR.logoUrl} alt={TITLE_SPONSOR.name} draggable="false"
                className="max-h-20 max-w-[200px] object-contain" />
            ) : (
              <div className="flex flex-col items-center gap-2">
                <p className="font-pixel text-purple tracking-widest" style={{ fontSize: '0.65rem' }}>
                  {TITLE_SPONSOR.name}
                </p>
                <p className="text-muted" style={{ fontSize: '0.55rem' }}>Logo placement</p>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="flex flex-col gap-3 flex-1 text-center sm:text-left">
            <span className="badge-purple text-xs w-fit mx-auto sm:mx-0">Title Sponsor</span>
            <h2 className="text-purple-2">{TITLE_SPONSOR.name}</h2>
            <p className="text-muted text-sm leading-relaxed">
              Our title sponsor powers the entire Hack The Planet experience — from infrastructure
              to prizes. Their commitment to cybersecurity education makes this event possible.
            </p>
            <p className="font-pixel text-purple-2 uppercase tracking-widest" style={{ fontSize: '0.55rem' }}>
              {TITLE_SPONSOR.tagline}
            </p>
          </div>
        </div>
      </section>

      {/* ── Platinum Sponsor ─────────────────────────────────────────────── */}
      <section className="flex flex-col gap-5">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-purple-2 uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.6rem' }}>
            ◆ Platinum Sponsor ◆
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>

        <div className="card relative flex flex-col sm:flex-row items-center gap-6 p-6 sm:p-8 border-border-accent"
          style={{ boxShadow: '0 0 30px rgba(155,125,255,0.1)' }}>
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />

          {/* Logo / placeholder */}
          <div className="flex items-center justify-center w-full sm:w-52 h-24 border border-border-accent bg-surface shrink-0">
            {PLATINUM_SPONSOR.logoUrl ? (
              <img src={PLATINUM_SPONSOR.logoUrl} alt={PLATINUM_SPONSOR.name} draggable="false"
                className="max-h-16 max-w-[160px] object-contain" />
            ) : (
              <div className="flex flex-col items-center gap-2">
                <p className="font-pixel text-purple-2 tracking-widest" style={{ fontSize: '0.6rem' }}>
                  {PLATINUM_SPONSOR.name}
                </p>
                <p className="text-muted" style={{ fontSize: '0.5rem' }}>Logo placement</p>
              </div>
            )}
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2 flex-1 text-center sm:text-left">
            <span className="badge text-xs w-fit mx-auto sm:mx-0 border-purple-2 text-purple-2">Platinum Sponsor</span>
            <h2 className="text-base text-purple-2">{PLATINUM_SPONSOR.name}</h2>
            <p className="text-muted text-sm leading-relaxed">
              Our platinum partner brings industry expertise and resources that elevate the
              competition experience for every participant at HTP 2026.
            </p>
            <p className="font-pixel text-muted uppercase tracking-widest" style={{ fontSize: '0.5rem' }}>
              {PLATINUM_SPONSOR.tagline}
            </p>
          </div>
        </div>
      </section>

      {/* ── Become a Sponsor CTA ─────────────────────────────────────────── */}
      <section className="card relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6 p-6 sm:p-8 border-border-accent">
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <span className="frame-corner frame-bl" aria-hidden="true" />
        <span className="frame-corner frame-br" aria-hidden="true" />
        <div className="flex flex-col gap-2">
          <p className="kicker">Partner with us</p>
          <h2 className="mt-1">Become a Sponsor</h2>
          <p className="text-muted text-sm leading-relaxed max-w-md">
            Reach <span className="text-text font-bold">500+ students and professionals</span> at
            OWASP Hack The Planet 2026. Sponsorship packages available for all tiers.
          </p>
          <div className="flex flex-wrap gap-4 mt-2 text-xs text-muted">
            {['Brand Visibility', 'Talent Pipeline', 'Community Impact', 'Technical Reach'].map((b) => (
              <span key={b} className="flex items-center gap-1.5">
                <span className="text-purple">✓</span> {b}
              </span>
            ))}
          </div>
        </div>
        <a
          href="mailto:owasp@sist.sathyabama.ac.in?subject=Sponsorship%20Inquiry%20-%20Hack%20The%20Planet%202026"
          className="btn-primary text-xs whitespace-nowrap px-6 py-4 shrink-0"
        >
          Contact Us →
        </a>
      </section>

    </div>
  );
}
