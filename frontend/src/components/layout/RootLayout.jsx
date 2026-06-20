import { Link, useLocation } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import ToastContainer from '../ui/ToastContainer.jsx';

const FULLSCREEN_ROUTES = ['/0x-h'];

export default function RootLayout({ children }) {
  const location = useLocation();
  const isFullscreen = FULLSCREEN_ROUTES.includes(location.pathname);

  if (isFullscreen) {
    return (
      <div className="min-h-screen text-text font-mono">
        {children}
        <ToastContainer />
      </div>
    );
  }

  return (
    <div className="min-h-screen text-text font-mono">
      <Navbar />

      {/* Brand Strip — OWASP dominant center, Sathyabama flanking */}
      <div
        className="w-full border-b border-border-accent"
        style={{
          background: 'linear-gradient(180deg, rgba(28,18,52,0.72) 0%, rgba(10,7,20,0.6) 100%)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
      >
        <div className="max-w-screen-xl mx-auto px-4 py-4 sm:py-5 flex items-center justify-center gap-4 sm:gap-6">
          {/* Planet Logo */}
          <Link to="/" className="flex-shrink-0">
            <img
              src="/planet_logo.png?v=2"
              alt="Hack The Planet"
              className="h-12 sm:h-14 object-contain drop-shadow-[0_0_12px_rgba(111,53,255,0.3)]"
              draggable="false"
            />
          </Link>

          {/* OWASP */}
          <Link to="/" className="flex-shrink-0">
            <img
              src="/owasp-logo.png"
              alt="OWASP SIST"
              className="h-10 sm:h-12 object-contain drop-shadow-[0_0_16px_rgba(111,53,255,0.4)]"
              draggable="false"
            />
          </Link>

          {/* Sathyabama */}
          <img
            src="/dome_bama.PNG"
            alt="Sathyabama University"
            className="h-10 sm:h-12 object-contain drop-shadow-[0_0_12px_rgba(111,53,255,0.3)]"
            draggable="false"
          />
        </div>
      </div>

      <main className="w-full max-w-screen-xl mx-auto px-3 sm:px-4 md:px-6 lg:px-12 py-6 sm:py-10 animate-page-in">
        {children}
      </main>
      <ToastContainer />
    </div>
  );
}
