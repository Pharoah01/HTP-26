import { Link } from 'react-router-dom';

export default function AuthErrorPage() {
  return (
    <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
      <h1 className="text-red-400 glow-title">AUTH ERROR</h1>
      <p className="text-muted text-sm">Authentication failed. Please try again.</p>
      <Link to="/" className="btn-secondary text-xs">Back to Home</Link>
    </div>
  );
}
