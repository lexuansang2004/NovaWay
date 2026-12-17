import { Route, Routes } from 'react-router-dom';
import SplashPage from '@/pages/SplashPage';
import LoginPage from '@/pages/LoginPage';
import DashboardPage from '@/pages/DashboardPage';
import VehiclesPage from '@/pages/VehiclesPage';
import ConnectionsPage from '@/pages/ConnectionsPage';
import VehicleAccessPage from '@/pages/VehicleAccessPage';
import JourneyRoute from '@/pages/JourneyRoute';
import AnalyticsPage from '@/pages/AnalyticsPage';
import AccountProfilePage from '@/pages/AccountProfilePage';
import AccountCredentialsPage, { PasswordPage } from '@/pages/AccountCredentialsPage';
import DriverProfilePage from '@/pages/DriverProfilePage';
import SettingsPage from '@/pages/SettingsPage';
import DeviceSetupPage from '@/pages/DeviceSetupPage';
import HelpPage from '@/pages/HelpPage';
import OfflineSyncPage from '@/pages/OfflineSyncPage';
import PrivacyPage from '@/pages/PrivacyPage';
import NotFoundPage from '@/pages/NotFoundPage';
import { AppLayout } from '@/layouts/AppLayout';

function App() {
  return (
    <Routes>
      {/* Public routes */}
      <Route path="/" element={<SplashPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<AccountCredentialsPage mode="register" />} />

      {/* Protected routes, bọc trong AppLayout (Sidebar + Main Area) */}
      <Route element={<AppLayout />}>
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/start-trip" element={<JourneyRoute />} />
        <Route path="/vehicles" element={<VehiclesPage />} />
        <Route path="/connections" element={<ConnectionsPage />} />
        <Route path="/vehicle-access" element={<VehicleAccessPage />} />
        <Route path="/trip-history" element={<AnalyticsPage />} />
        <Route path="/offline-sync" element={<OfflineSyncPage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/setup" element={<DeviceSetupPage />} />
        <Route path="/account/profile" element={<AccountProfilePage />} />
        <Route path="/account/password" element={<PasswordPage />} />
        <Route path="/account/driver" element={<DriverProfilePage />} />
        <Route path="/account/privacy" element={<PrivacyPage />} />
        <Route path="/help" element={<HelpPage />} />

        {/* Catch-all: URL không khớp route nào. Đặt trong AppLayout để người
            đã đăng nhập vẫn còn Sidebar đi tiếp; người chưa đăng nhập bị auth
            guard đẩy về /login như mọi route bảo vệ khác. */}
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

export default App;
