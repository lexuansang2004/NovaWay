import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { ResponsiveNavigation } from '@/components/layout/ResponsiveNavigation';
import { SessionCheckErrorScreen } from '@/components/auth/SessionCheckError';
import { MotionPreferenceStatus } from '@/components/settings/MotionPreferenceStatus';
import { MotionPreferenceProvider } from '@/contexts/MotionPreferenceProvider';
import { endLocalSession, retrySessionCheck } from '@/services/authSession';
import { useSessionCheck } from '@/services/useSessionCheck';
import { JourneyWorkspace } from '@/components/journey/JourneyWorkspace';
import { AccountPresenceWorker } from '@/components/AccountPresenceWorker';
import { OfflineGpsWorker } from '@/components/OfflineGpsWorker';
import { useLocale } from '@/contexts/locale';

// Layout chính cho các route bảo vệ (sau khi đăng nhập).
// Auth guard: xác thực token với backend qua GET /api/auth/me mỗi lần mount
// (kể cả sau khi reload trang) — không chỉ tin vào việc có token trong
// sessionStorage, vì token có thể đã hết hạn hoặc không còn hợp lệ.
//
// WEB-01 (docs/web/WEB_ACCOUNT_RWD_SPEC.md §4.1): lỗi khác 401 (mạng, 5xx,
// 403, 429, quá 15 giây) không còn treo ở màn hình chờ và không tự đăng xuất —
// hiện màn lỗi có "Thử lại" và "Đăng nhập lại", token vẫn được giữ. Route đang
// mở không đổi trong lúc đó, nên thử lại thành công là vào đúng trang đã yêu cầu.
export function AppLayout() {
  const session = useSessionCheck();
  const { t } = useLocale();
  const immersive = useLocation().pathname === '/start-trip';

  if (session.status === 'checking') {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-slate-950 text-sm text-slate-400">
        {t('Đang kiểm tra phiên đăng nhập...', 'Checking your session…')}
      </div>
    );
  }

  if (session.status === 'error') {
    return (
      <SessionCheckErrorScreen
        failure={session.failure}
        onRetry={retrySessionCheck}
        onRelogin={endLocalSession}
      />
    );
  }

  if (session.status === 'unauthenticated' || !session.user) {
    return <Navigate to="/login" replace />;
  }

  // WEB-12 (WEB-D13): the account's motion preference applies only here, for
  // the user this mount has verified; checking/error/login above stay OS-only.
  return (
    <MotionPreferenceProvider userId={session.user.id}>
      <JourneyWorkspace key={session.user.id}>
      <OfflineGpsWorker />
      <AccountPresenceWorker />
      <div className="flex h-dvh w-full flex-col overflow-hidden bg-slate-950 text-slate-100 min-[1024px]:flex-row">
        <ResponsiveNavigation />
        <main id="main-content" className={`relative min-h-0 min-w-0 flex-1 ${immersive ? 'h-full overflow-hidden' : 'overflow-y-auto'}`}>
          <div className={immersive ? 'absolute left-16 right-3 top-16 z-30 max-w-md' : undefined}><MotionPreferenceStatus /></div>
          <Outlet />
        </main>
      </div>
      </JourneyWorkspace>
    </MotionPreferenceProvider>
  );
}
