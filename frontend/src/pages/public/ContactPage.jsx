export default function ContactPage() {
  return (
    <div className="flex flex-col gap-8">
      <section>
        <p className="kicker">Get in Touch</p>
        <h1 className="glow-title mt-2">Contact</h1>
        <p className="text-muted text-sm mt-2">
          Questions about registration, schedule, or partnerships? We're here.
        </p>
      </section>

      <div className="card flex flex-col gap-6">
        <h2>Official Channels</h2>
        <div className="flex flex-col gap-3">
          {[
            ["Email", "mailto:harishpushan@gmail.com", "harishpushan@gmail.com"],
            [
              "OWASP Instagram",
              "https://www.instagram.com/owasp.sist",
              "Instagram Updates",
            ],
          ].map(([label, href, text]) => (
            <div
              key={label}
              className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6 border border-border p-6 transition-all duration-300 ease-out transform-gpu will-change-transform hover:border-purple-2 hover:bg-purple/5 hover:scale-[1.01] hover:shadow-[0_0_20px_rgba(111,53,255,0.25)]"
            >
              <span className="font-pixel text-xs text-purple-2 md:min-w-[160px]">
                {label}
              </span>

              <a
                href={href}
                target={href.startsWith("http") ? "_blank" : undefined}
                rel="noreferrer"
                className="text-sm text-text hover:text-purple-2 break-all"
              >
                {text}
              </a>
            </div>
          ))}
        </div>

        <h2>Enquiry Details</h2>
        <div className="flex flex-col gap-3">
          {[
            ["Secretary Name", null, "Nithila R"],
            [
              "Secretary Email",
              "mailto:nithilar04@gmail.com",
              "nithilar04@gmail.com",
            ],
            ["WhatsApp", "https://wa.me/919867643911", "Message on WhatsApp"],
          ].map(([label, href, text]) => (
            <div
              key={label}
              className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6 border border-border p-6 transition-all duration-300 ease-out transform-gpu will-change-transform hover:border-purple-2 hover:bg-purple/5 hover:scale-[1.01] hover:shadow-[0_0_20px_rgba(111,53,255,0.25)]"
            >
              <span className="font-pixel text-xs text-purple-2 md:min-w-[160px]">
                {label}
              </span>

              {href ? (
                <a
                  href={href}
                  target={href.startsWith("http") ? "_blank" : undefined}
                  rel="noreferrer"
                  className="text-sm text-text hover:text-purple-2 break-all"
                >
                  {text}
                </a>
              ) : (
                <span className="text-sm text-text">{text}</span>
              )}
            </div>
          ))}
        </div>

        <h2>Admin Details</h2>
        <div className="flex flex-col gap-3">
          {[
            ["Admin", null, "Jaswanth T"],
            [
              "Admin Email",
              "mailto:elavarasanjaswanth001@gmail.com",
              "elavarasanjaswanth001@gmail.com",
            ],
            ["WhatsApp", "https://wa.me/916382980470", "Message on WhatsApp"],
          ].map(([label, href, text]) => (
            <div
              key={label}
              className="flex flex-col md:flex-row md:items-center gap-3 md:gap-6 border border-border p-6 transition-all duration-300 ease-out transform-gpu will-change-transform hover:border-purple-2 hover:bg-purple/5 hover:scale-[1.01] hover:shadow-[0_0_20px_rgba(111,53,255,0.25)]"
            >
              <span className="font-pixel text-xs text-purple-2 md:min-w-[160px]">
                {label}
              </span>

              {href ? (
                <a
                  href={href}
                  target={href.startsWith("http") ? "_blank" : undefined}
                  rel="noreferrer"
                  className="text-sm text-text hover:text-purple-2 break-all"
                >
                  {text}
                </a>
              ) : (
                <span className="text-sm text-text">{text}</span>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
