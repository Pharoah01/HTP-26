import { Routes, Route } from 'react-router-dom';
import { useEffect, lazy, Suspense } from 'react';
import { useAuthStore } from './store/authStore.js';
import { authApi } from './api/index.js';
import { useInactivityTimeout } from './hooks/useInactivityTimeout.js';
import { usePlatformStatus } from './hooks/usePlatformStatus.js';
import SessionWarningModal from './components/auth/SessionWarningModal.jsx';
import PlatformModeBanner from './components/common/PlatformModeBanner.jsx';
import RootLayout from './components/layout/RootLayout.jsx';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';

// Public pages (eager — needed for first paint)
import HomePage from './pages/public/HomePage.jsx';
import EventsPage from './pages/public/EventsPage.jsx';
import EventDetailPage from './pages/public/EventDetailPage.jsx';
import AuthCallbackPage from './pages/public/AuthCallbackPage.jsx';
import AuthErrorPage from './pages/public/AuthErrorPage.jsx';

// Lazy-loaded pages
const ContactPage = lazy(() => import('./pages/public/ContactPage.jsx'));
const SponsorsPage = lazy(() => import('./pages/public/SponsorsPage.jsx'));
const MaintenancePage = lazy(() => import('./pages/public/MaintenancePage.jsx'));
const HackathonTimerPage = lazy(() => import('./pages/public/HackathonTimer.jsx'));
const FaqPage = lazy(() => import('./pages/public/FaqPage.jsx'));
const ProfileCompletePage = lazy(() => import('./pages/participant/ProfileCompletePage.jsx'));
const DashboardPage = lazy(() => import('./pages/participant/DashboardPage.jsx'));
const MyQrPage = lazy(() => import('./pages/participant/MyQrPage.jsx'));
const CertificatesPage = lazy(() => import('./pages/participant/CertificatesPage.jsx'));
const TeamsPage = lazy(() => import('./pages/participant/TeamsPage.jsx'));
const HackathonConsentPage = lazy(() => import('./pages/participant/HackathonConsentPage.jsx'));
const ProfileEditPage = lazy(() => import('./pages/participant/ProfileEditPage.jsx'));
const RulesRegulationsPage = lazy(() => import('./pages/participant/RulesRegulationsPage.jsx'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard.jsx'));
const AdminUsers = lazy(() => import('./pages/admin/AdminUsers.jsx'));
const AdminEvents = lazy(() => import('./pages/admin/AdminEvents.jsx'));
const AdminAttendance = lazy(() => import('./pages/admin/AdminAttendance.jsx'));
const AdminReplacements = lazy(() => import('./pages/admin/AdminReplacements.jsx'));
const AdminAuditLogs = lazy(() => import('./pages/admin/AdminAuditLogs.jsx'));
const AdminIncidents = lazy(() => import('./pages/admin/AdminIncidents.jsx'));
const AdminEmailLogs = lazy(() => import('./pages/admin/AdminEmailLogs.jsx'));
const AdminMonitor = lazy(() => import('./pages/admin/AdminMonitor.jsx'));
const AdminReset = lazy(() => import('./pages/admin/AdminReset.jsx'));
const AdminSponsors = lazy(() => import('./pages/admin/AdminSponsors.jsx'));
const AdminRsvp = lazy(() => import('./pages/admin/AdminRsvp.jsx'));
const AdminCampaigns = lazy(() => import('./pages/admin/AdminCampaigns.jsx'));
const AdminHackathon = lazy(() => import('./pages/admin/AdminHackathon.jsx'));
const AdminRegistrations = lazy(() => import('./pages/admin/AdminRegistrations.jsx'));
const AdminTeams = lazy(() => import('./pages/admin/AdminTeams.jsx'));
const AdminPlatformControls = lazy(() => import('./pages/admin/AdminPlatformControls.jsx'));
const AdminStats = lazy(() => import('./pages/admin/AdminStats.jsx'));
const OpsDashboard = lazy(() => import('./pages/ops/OpsDashboard.jsx'));
const OpsQrScanner = lazy(() => import('./pages/ops/OpsQrScanner.jsx'));
const OpsLookup = lazy(() => import('./pages/ops/OpsLookup.jsx'));

export default function App() {
  const { login, setLoading, accessToken } = useAuthStore();

  // Role-based session timeout with warning modal
  const { showWarning, countdown, handleStayLoggedIn, handleLogout, setPolicy } = useInactivityTimeout();

  // Fetch platform operational status (maintenance, freeze, lockdown)
  usePlatformStatus();

  // Restore session on mount
  useEffect(() => {
    if (!accessToken) { setLoading(false); return; }
    authApi.me()
      .then((r) => {
        login(r.data.data.user, accessToken);
        // Apply backend session policy to frontend timer
        if (r.data.data.sessionPolicy) setPolicy(r.data.data.sessionPolicy);
      })
      .catch(() => setLoading(false))
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line

  return (
    <RootLayout>
      <PlatformModeBanner />
      {showWarning && (
        <SessionWarningModal
          countdown={countdown}
          onStay={handleStayLoggedIn}
          onLogout={handleLogout}
        />
      )}
      <Suspense fallback={<div className="skeleton h-64 mt-8" />}>
      <Routes>
        {/* Public */}
        <Route path="/" element={<HomePage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/sponsors" element={<SponsorsPage />} />
        <Route path="/maintenance" element={<MaintenancePage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/auth/error" element={<AuthErrorPage />} />
        <Route path="/0x-h" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><HackathonTimerPage /></ProtectedRoute>
        } />

        {/* Participant */}
        <Route path="/profile/complete" element={
          <ProtectedRoute><ProfileCompletePage /></ProtectedRoute>
        } />
        <Route path="/dashboard" element={
          <ProtectedRoute><DashboardPage /></ProtectedRoute>
        } />
        <Route path="/my-qr/:eventId" element={
          <ProtectedRoute><MyQrPage /></ProtectedRoute>
        } />
        <Route path="/certificates" element={
          <ProtectedRoute><CertificatesPage /></ProtectedRoute>
        } />
        <Route path="/hackathon-consent" element={
          <ProtectedRoute><HackathonConsentPage /></ProtectedRoute>
        } />
        <Route path="/teams" element={
          <ProtectedRoute><TeamsPage /></ProtectedRoute>
        } />
        <Route path="/profile/edit" element={
          <ProtectedRoute><ProfileEditPage /></ProtectedRoute>
        } />
        <Route path="/rules" element={<RulesRegulationsPage />} />

        {/* Admin */}
        <Route path="/admin" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminDashboard /></ProtectedRoute>
        } />
        <Route path="/admin/users" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminUsers /></ProtectedRoute>
        } />
        <Route path="/admin/events" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminEvents /></ProtectedRoute>
        } />
        <Route path="/admin/attendance" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminAttendance /></ProtectedRoute>
        } />
        <Route path="/admin/replacements" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminReplacements /></ProtectedRoute>
        } />
        <Route path="/admin/audit-logs" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminAuditLogs /></ProtectedRoute>
        } />
        <Route path="/admin/incidents" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminIncidents /></ProtectedRoute>
        } />
        <Route path="/admin/email-logs" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminEmailLogs /></ProtectedRoute>
        } />
        <Route path="/admin/monitor" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminMonitor /></ProtectedRoute>
        } />
        <Route path="/admin/reset" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminReset /></ProtectedRoute>
        } />
        <Route path="/admin/sponsors" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminSponsors /></ProtectedRoute>
        } />
        <Route path="/admin/rsvp" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminRsvp /></ProtectedRoute>
        } />
        <Route path="/admin/campaigns" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminCampaigns /></ProtectedRoute>
        } />
        <Route path="/admin/hackathon" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminHackathon /></ProtectedRoute>
        } />
        <Route path="/admin/registrations" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminRegistrations /></ProtectedRoute>
        } />
        <Route path="/admin/teams" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN']}><AdminTeams /></ProtectedRoute>
        } />
        <Route path="/admin/platform" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminPlatformControls /></ProtectedRoute>
        } />
        <Route path="/admin/stats" element={
          <ProtectedRoute roles={['SUPER_ADMIN']}><AdminStats /></ProtectedRoute>
        } />

        {/* Ops */}
        <Route path="/ops" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN','OWASPHTP26']}><OpsDashboard /></ProtectedRoute>
        } />
        <Route path="/ops/scan" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN','OWASPHTP26']}><OpsQrScanner /></ProtectedRoute>
        } />
        <Route path="/ops/lookup" element={
          <ProtectedRoute roles={['SUPER_ADMIN','ADMIN','OWASPHTP26']}><OpsLookup /></ProtectedRoute>
        } />

        {/* 404 */}
        <Route path="*" element={
          <div className="flex flex-col items-center justify-center min-h-[60vh] gap-4">
            <h1 className="glow-title text-purple">404</h1>
            <p className="text-muted font-pixel text-xs">PAGE NOT FOUND</p>
          </div>
        } />
      </Routes>
      </Suspense>
    </RootLayout>
  );
}
