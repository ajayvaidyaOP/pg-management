import { useLayoutEffect } from 'react';
import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { useApp } from './lib/context';
import Shell from './components/Shell';
import Dashboard from './pages/Dashboard';
import Properties from './pages/Properties';
import Rooms from './pages/Rooms';
import Tenants from './pages/Tenants';
import ModulePage from './pages/ModulePage';
import Settings, { Integrations } from './pages/Settings';
import Subscription from './pages/Subscription';
import Notifications from './pages/Notifications';
import Reports from './pages/Reports';
import Auth from './pages/Auth';
import Onboarding from './pages/Onboarding';
import Admin from './pages/Admin';
import { Enquiries, Bookings } from './pages/Crm';
import Team from './pages/Team';
import Profile from './pages/Profile';
import CheckInOut from './pages/CheckInOut';
import { modules } from './lib/modules';
import { Skeleton } from './components/ui';
import RentPanel from './components/RentPanel';
export default function App() {
  const { user, loading } = useApp();
  const location = useLocation();
  const adminTab = location.pathname === '/admin' ? new URLSearchParams(location.search).get('tab') : '';
  useLayoutEffect(() => { window.scrollTo(0, 0); }, [location.pathname, adminTab]);
  const authRoutes = [
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/verify-email',
    '/accept-invite',
  ];
  if (loading)
    return (
      <div style={{ padding: 40, display: 'grid', gap: 20 }}>
        <Skeleton className="h-12" />
        <Skeleton className="h-40" />
        <Skeleton className="h-80" />
      </div>
    );
  if (!user && !authRoutes.includes(location.pathname))
    return <Navigate to="/login" replace />;
  if (
    user?.role === 'SUPER_ADMIN' &&
    !authRoutes.includes(location.pathname) &&
    location.pathname !== '/admin'
  )
    return <Navigate to="/admin" replace />;
  return (
    <Routes>
      <Route path="/login" element={<Auth />} />
      <Route path="/register" element={<Auth mode="register" />} />
      <Route path="/forgot-password" element={<Auth mode="forgot" />} />
      <Route path="/reset-password" element={<Auth mode="reset" />} />
      <Route path="/verify-email" element={<Auth mode="verify" />} />
      <Route path="/accept-invite" element={<Auth mode="invite" />} />
      <Route
        path="*"
        element={
          <Shell>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/properties" element={<Properties />} />
              <Route path="/rooms" element={<Rooms />} />
              <Route path="/tenants" element={<Tenants />} />
              <Route path="/enquiries" element={<Enquiries />} />
              <Route path="/bookings" element={<Bookings />} />
              <Route path="/users" element={<Team />} />
              <Route path="/managers" element={<Team managers />} />
              <Route path="/profile" element={<Profile />} />
              <Route path="/check-in-out" element={<CheckInOut />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/subscription" element={<Subscription />} />
              <Route path="/integrations" element={<Integrations />} />
              <Route path="/notifications" element={<Notifications />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/rent-reminders" element={<RentPanel standalone />} />
              <Route path="/analytics" element={<Reports analytics />} />
              <Route path="/onboarding" element={<Onboarding />} />
              <Route path="/admin" element={<Admin />} />
              {Object.keys(modules)
                .filter(
                  (m) =>
                    ![
                      'enquiries',
                      'bookings',
                      'users',
                      'check-in-out',
                    ].includes(m),
                )
                .map((m) => (
                  <Route path={`/${m}`} key={m} element={<ModulePage />} />
                ))}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Shell>
        }
      />
    </Routes>
  );
}
