export default function SponsorMarquee({ sponsors, direction = 'left', speed = 40 }) {
  const repeated = [...sponsors, ...sponsors, ...sponsors, ...sponsors];
  const duration = `${Math.max(18, sponsors.length * speed)}s`;
  const anim = direction === 'right' ? 'marquee-right' : 'marquee-left';

  return (
    <div
      className="overflow-hidden w-full py-1"
      style={{
        maskImage: 'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)',
        WebkitMaskImage: 'linear-gradient(to right, transparent 0%, black 8%, black 92%, transparent 100%)',
      }}
    >
      <div
        className={`flex items-center gap-8 sm:gap-14 w-max ${anim}`}
        style={{ animationDuration: duration, animationTimingFunction: 'linear' }}
      >
        {repeated.map((s, i) => (
          <div
            key={i}
            className="flex-shrink-0 flex items-center justify-center group"
            style={{ minWidth: s.logoUrl ? 120 : 160 }}
          >
            {s.logoUrl ? (
              <img
                src={s.logoUrl}
                alt={s.name}
                draggable="false"
                className="h-10 sm:h-12 max-w-[140px] object-contain brightness-0 invert opacity-70 group-hover:opacity-100 group-hover:brightness-100 group-hover:invert-0 transition-all duration-300"
              />
            ) : (
              <div className="flex flex-col items-center gap-1">
                {/* Placeholder logo box */}
                <div className="w-10 h-10 border border-border-accent flex items-center justify-center opacity-50 group-hover:opacity-100 group-hover:border-purple transition-all duration-300">
                  <span className="text-purple-2 font-pixel" style={{ fontSize: '0.5rem' }}>
                    {s.name.slice(0, 2).toUpperCase()}
                  </span>
                </div>
                <span
                  className="font-pixel text-muted group-hover:text-purple-2 transition-colors duration-300 text-center whitespace-nowrap"
                  style={{ fontSize: '0.5rem' }}
                >
                  {s.name}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
