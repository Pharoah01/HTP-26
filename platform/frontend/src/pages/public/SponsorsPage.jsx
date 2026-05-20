import SponsorMarquee from '../../components/sponsors/SponsorMarquee.jsx';

const TITLE_SPONSOR = {
  name: 'CloudSEK',
  tagline: 'Title Sponsor - HTP 2026',
  logoUrl: 'https://cdn.prod.website-files.com/634fc5026f66af518e897c77/634fc9354ba9486197b82cef_CloudSEK%20Logo.svg',
  description: 'CloudSEK is a contextual AI company that predicts cyber threats. Their platform helps organizations discover and resolve digital threats using AI and machine learning.',
  website: 'https://cloudsek.com',
};

const PLATINUM_SPONSOR = {
  name: 'Coming Soon',
  tagline: 'Platinum Sponsor - HTP 2026',
  logoUrl: null,
  description: 'Our platinum sponsor will be revealed soon. Stay tuned for updates.',
};

const VOUCHER_SPONSOR = {
  name: 'TryHackMe',
  tagline: 'Voucher Sponsor - HTP 2026',
  logoUrl: 'https://assets.tryhackme.com/img/logo/tryhackme_logo_full.svg',
  description: 'TryHackMe is a hands-on cybersecurity training platform. They provide vouchers and learning paths for participants to sharpen their skills.',
  website: 'https://tryhackme.com',
};

// All sponsors for the marquee strip
const ALL_SPONSORS = [TITLE_SPONSOR, PLATINUM_SPONSOR, VOUCHER_SPONSOR];

export default function SponsorsPage() {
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
          These organisations power the next generation of cybersecurity talent.
          Their support makes Hack The Planet possible.
        </p>
      </section>

      {/* Scrolling sponsor strip */}
      <section className="flex flex-col gap-2">
        <div className="flex items-center gap-3 mb-2">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-purple-2 uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.55rem' }}>
            Presented By
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>
        <div className="border-y border-border-accent py-5" style={{ background: 'rgba(18,12,36,0.6)' }}>
          <SponsorMarquee sponsors={ALL_SPONSORS} direction="left" speed={50} />
        </div>
      </section>

      {/* Title Sponsor — CloudSEK */}
      <section className="flex flex-col gap-4 sm:gap-5">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-purple uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.6rem' }}>
            Title Sponsor
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>

        <div
          className="card scanline relative flex flex-col sm:flex-row items-center justify-between gap-6 sm:gap-8 p-5 sm:p-8 md:p-10 border-purple group"
          style={{ boxShadow: '0 0 60px rgba(111,53,255,0.2), inset 0 0 0 1px rgba(111,53,255,0.15)' }}
        >
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />

          {/* Logo */}
          <div className="flex items-center justify-center w-full sm:w-64 h-24 sm:h-28 border border-purple bg-[rgba(111,53,255,0.06)] shrink-0 p-4">
            <img
              src={TITLE_SPONSOR.logoUrl}
              alt={TITLE_SPONSOR.name}
              draggable="false"
              className="max-h-16 sm:max-h-20 max-w-[200px] object-contain brightness-0 invert transition-all duration-300 group-hover:brightness-100 group-hover:invert-0"
            />
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2 sm:gap-3 flex-1 text-center sm:text-left">
            <span className="badge-purple text-xs w-fit mx-auto sm:mx-0">Title Sponsor</span>
            <h2 className="text-lg sm:text-xl text-purple-2">{TITLE_SPONSOR.name}</h2>
            <p className="text-muted text-xs sm:text-sm leading-relaxed">
              {TITLE_SPONSOR.description}
            </p>
            <p className="font-pixel text-purple-2 uppercase tracking-widest" style={{ fontSize: '0.55rem' }}>
              {TITLE_SPONSOR.tagline}
            </p>
            {TITLE_SPONSOR.website && (
              <a
                href={TITLE_SPONSOR.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-purple hover:text-purple-2 transition-colors w-fit mx-auto sm:mx-0"
              >
                Visit Website →
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Platinum Sponsor — Coming Soon */}
      <section className="flex flex-col gap-4 sm:gap-5">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-purple-2 uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.6rem' }}>
            Platinum Sponsor
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>

        <div className="card relative flex flex-col items-center justify-center gap-4 p-6 sm:p-8 md:p-10 border-border-accent border-dashed"
          style={{ boxShadow: '0 0 30px rgba(155,125,255,0.08)' }}>
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />

          <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-full border-2 border-dashed border-purple/40 flex items-center justify-center">
            <span className="font-pixel text-purple/60 text-lg sm:text-xl">?</span>
          </div>
          <div className="flex flex-col items-center gap-2 text-center">
            <span className="badge text-xs border-purple-2 text-purple-2 w-fit">Platinum Sponsor</span>
            <h2 className="text-base sm:text-lg text-purple-2/70">Coming Soon</h2>
            <p className="text-muted text-xs sm:text-sm leading-relaxed max-w-sm">
              Our platinum sponsor will be revealed soon. Stay tuned for updates.
            </p>
            <p className="font-pixel text-muted/60 uppercase tracking-widest mt-1" style={{ fontSize: '0.5rem' }}>
              To be announced
            </p>
          </div>
        </div>
      </section>

      {/* Voucher Sponsor — TryHackMe */}
      <section className="flex flex-col gap-4 sm:gap-5">
        <div className="flex items-center gap-3">
          <div className="flex-1 h-px bg-border-accent" />
          <p className="font-pixel text-green-400 uppercase tracking-widest whitespace-nowrap" style={{ fontSize: '0.6rem' }}>
            Voucher Sponsor
          </p>
          <div className="flex-1 h-px bg-border-accent" />
        </div>

        <div className="card relative flex flex-col sm:flex-row items-center gap-5 sm:gap-6 p-5 sm:p-8 border-border-accent"
          style={{ boxShadow: '0 0 30px rgba(74,222,128,0.08)' }}>
          <span className="frame-corner frame-tl" aria-hidden="true" />
          <span className="frame-corner frame-tr" aria-hidden="true" />
          <span className="frame-corner frame-bl" aria-hidden="true" />
          <span className="frame-corner frame-br" aria-hidden="true" />

          {/* Logo */}
          <div className="flex items-center justify-center w-full sm:w-52 h-20 sm:h-24 border border-border-accent bg-white/5 shrink-0 p-3 rounded-sm">
            <img
              src={VOUCHER_SPONSOR.logoUrl}
              alt={VOUCHER_SPONSOR.name}
              draggable="false"
              className="max-h-14 sm:max-h-16 max-w-[160px] object-contain"
            />
          </div>

          {/* Description */}
          <div className="flex flex-col gap-2 flex-1 text-center sm:text-left">
            <span className="badge text-xs w-fit mx-auto sm:mx-0 border-green-400/60 text-green-400">Voucher Sponsor</span>
            <h2 className="text-base sm:text-lg text-purple-2">{VOUCHER_SPONSOR.name}</h2>
            <p className="text-muted text-xs sm:text-sm leading-relaxed">
              {VOUCHER_SPONSOR.description}
            </p>
            <p className="font-pixel text-muted uppercase tracking-widest" style={{ fontSize: '0.5rem' }}>
              {VOUCHER_SPONSOR.tagline}
            </p>
            {VOUCHER_SPONSOR.website && (
              <a
                href={VOUCHER_SPONSOR.website}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-green-400 hover:text-green-300 transition-colors w-fit mx-auto sm:mx-0"
              >
                Visit Website →
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Become a Sponsor CTA */}
      <section className="card relative flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 sm:gap-6 p-5 sm:p-6 md:p-8 border-border-accent">
        <span className="frame-corner frame-tl" aria-hidden="true" />
        <span className="frame-corner frame-tr" aria-hidden="true" />
        <span className="frame-corner frame-bl" aria-hidden="true" />
        <span className="frame-corner frame-br" aria-hidden="true" />
        <div className="flex flex-col gap-2">
          <p className="kicker">Partner with us</p>
          <h2 className="mt-1 text-base sm:text-lg">Become a Sponsor</h2>
          <p className="text-muted text-xs sm:text-sm leading-relaxed max-w-md">
            Reach <span className="text-text font-bold">500+ students and professionals</span> at
            OWASP Hack The Planet 2026. Sponsorship packages available for all tiers.
          </p>
          <div className="flex flex-wrap gap-3 sm:gap-4 mt-2 text-xs text-muted">
            {['Brand Visibility', 'Talent Pipeline', 'Community Impact', 'Technical Reach'].map((b) => (
              <span key={b} className="flex items-center gap-1.5">
                <span className="text-purple">+</span> {b}
              </span>
            ))}
          </div>
        </div>
        <a
          href="mailto:owasp@sist.sathyabama.ac.in?subject=Sponsorship%20Inquiry%20-%20Hack%20The%20Planet%202026"
          className="btn-primary text-xs whitespace-nowrap px-5 py-3 shrink-0 w-full sm:w-auto text-center"
        >
          Contact Us →
        </a>
      </section>

    </div>
  );
}
