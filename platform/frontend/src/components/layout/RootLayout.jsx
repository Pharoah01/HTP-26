import { Link } from 'react-router-dom';
import Navbar from './Navbar.jsx';
import ToastContainer from '../ui/ToastContainer.jsx';

export default function RootLayout({ children }) {
  return (
    <div className="min-h-screen text-text font-mono">
      <Navbar />

      {/* University strip */}
      <div
        className="w-full flex flex-col items-center py-3 sm:py-5 border-b border-border-accent"
        style={{
          background: 'linear-gradient(180deg, rgba(28,18,52,0.72) 0%, rgba(10,7,20,0.6) 100%)',
          backdropFilter: 'blur(16px)',
          WebkitBackdropFilter: 'blur(16px)',
        }}
      >
        <Link to="/" className="flex flex-col items-center gap-1.5">
          <img
            src="/owasp-logo.png"
            alt="OWASP SIST"
            className="h-12 sm:h-16 object-contain drop-shadow-[0_0_12px_rgba(111,53,255,0.35)]"
          />
          {/* <p className="text-purple-2 uppercase tracking-widest"
            style={{ fontFamily: "'Press Start 2P', monospace", fontSize: '0.55rem' }}>
            OWASP Student Chapter | Sathyabama
          </p> */}
        </Link>
      </div>

      <main className="w-full max-w-screen-xl mx-auto px-3 sm:px-4 md:px-6 lg:px-12 py-6 sm:py-10 animate-page-in">
        {children}
      </main>
      <ToastContainer />
    </div>
  );
}
