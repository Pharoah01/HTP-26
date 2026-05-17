import { Routes, Route, useSearchParams, useNavigate } from 'react-router-dom';
import { useEffect } from 'react';
import { useAuthStore } from './store/authStore.js';
import { authApi } from './api/index.js';
import RootLayout from './components/layout/RootLayout.jsx';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';

// Public pages
import HomePage from './pages/public/HomePage.jsx';
import EventsPage from './pages/public/EventsPage.jsx';
import EventDetailPage from './pages/public/EventDetailPage.jsx';
import SchedulePage from './pages/public/SchedulePage.jsx';
import ContactPage from './pages/public/ContactPage.jsx';
import SponsorsPage from './pages/public/SponsorsPage.jsx';
import AuthCallbackPage from './pages/public/AuthCallbackPage.jsx';
import AuthErrorPage from './pages/public/AuthErrorPage.jsx';

// Participant pages
import ProfileCompletePage from './pages/participant/ProfileCompletePage.jsx';
import DashboardPage from './pages/participant/DashboardPage.jsx';
import MyQrPage from './pages/participant/MyQrPage.jsx';
import CertificatesPage from './pages/participant/CertificatesPage.jsx';
import TeamsPage from './pages/participant/TeamsPage.jsx';
import ProfileEditPage from './pages/participant/ProfileEditPage.jsx';
import RulesRegulationsPage from './pages/participant/RulesRegulationsPage.jsx';

// Admin pages
import AdminDashboard from './pages/admin/AdminDashboard.jsx';
import AdminUsers from './pages/admin/AdminUsers.jsx';
import AdminEvents from './pages/admin/AdminEvents.jsx';
import AdminAttendance from './pages/admin/AdminAttendance.jsx';
import AdminReplacements from './pages/admin/AdminReplacements.jsx';
import AdminAuditLogs from './pages/admin/AdminAuditLogs.jsx';
import AdminIncidents from './pages/admin/AdminIncidents.jsx';
import AdminEmailLogs from './pages/admin/AdminEmailLogs.jsx';
import AdminMonitor from './pages/admin/AdminMonitor.jsx';
import AdminReset from './pages/admin/AdminReset.jsx';

// Ops pages
import OpsDashboard from './pages/ops/OpsDashboard.jsx';
import OpsQrScanner from './pages/ops/OpsQrScanner.jsx';
import OpsLookup from './pages/ops/OpsLookup.jsx';

export default function App() {
  const { login, setLoading, accessToken } = useAuthStore();

  // Restore session on mount
  useEffect(() => {
    if (!accessToken) { setLoading(false); return; }
    authApi.me()
      .then((r) => login(r.data.data.user, accessToken))
      .catch(() => setLoading(false))
      .finally(() => setLoading(false));
  }, []); // eslint-disable-line

  return (
    <RootLayout>
      <Routes>
        {/* Public */}
        <Route path="/" element={<HomePage />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/events/:id" element={<EventDetailPage />} />
        <Route path="/schedule" element={<SchedulePage />} />
        <Route path="/contact" element={<ContactPage />} />
        <Route path="/sponsors" element={<SponsorsPage />} />
        <Route path="/auth/callback" element={<AuthCallbackPage />} />
        <Route path="/auth/error" element={<AuthErrorPage />} />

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
    </RootLayout>
  );
}
