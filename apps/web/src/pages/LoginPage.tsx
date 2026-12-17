import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AccountNavigationLink } from '@/components/account/AccountNavigationLink';
import { Navigation } from 'lucide-react';
import { LoginForm, type LoginSubmitPayload } from '@/components/auth/LoginForm';
import { MapGridBackdrop } from '@/components/common/MapGridBackdrop';
import { Entrance } from '@/components/common/Entrance';
import { SessionCheckNotice, SessionCheckProgress } from '@/components/auth/SessionCheckError';
import { endLocalSession, retrySessionCheck, signIn } from '@/services/authSession';
import { useSessionCheck } from '@/services/useSessionCheck';
import { clearPasswordChangedNotice, hasPasswordChangedNotice } from '@/services/accountService';
import { iosSavedSignIn } from '@/services/iosSavedSignIn';

// Xác thực khuôn mặt gắn phương tiện (FaceScanner, FR-BIOMETRIC) là luồng chọn
// xe trước khi bắt đầu chuyến đi, không phải cổng đăng nhập tài khoản — sẽ tích
// hợp ở đúng step làm UI chọn xe/bắt đầu chuyến đi, không phải ở đây.
export default function LoginPage() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [passwordChanged] = useState(hasPasswordChangedNotice);
  const interactive = useRef(false);
  useEffect(() => { clearPasswordChangedNotice(); }, []);
  const session = useSessionCheck();

  // Covers both ways of ending up signed in on this page: the token already
  // in storage turned out to be valid, or the form below just signed in.
  useEffect(() => {
    if (session.status === 'authenticated') {
      navigate(interactive.current && session.user?.onboarding && !session.user.onboarding.onboarding_seen_at
        ? '/setup?welcome=1' : '/dashboard', { replace: true });
    }
  }, [session.status, session.user, navigate]);

  async function handleSubmit({ email, password, rememberOnDevice }: LoginSubmitPayload) {
    interactive.current = true;
    try {
      await signIn(email, password, rememberOnDevice ? async user => {
        await iosSavedSignIn({ action: 'save', email: user.email, password })?.catch(() => {});
      } : undefined);
    }
    catch (error) { interactive.current = false; throw error; }
  }

  return (
    <div className="relative isolate flex min-h-dvh w-full min-w-0 flex-col bg-slate-950 text-white lg:flex-row">
      <MapGridBackdrop />

      {/* Cột trái: brand + visual (ẩn trên mobile) */}
      <div className="relative z-10 hidden min-w-0 flex-1 basis-0 flex-col justify-between gap-12 px-6 py-8 [overflow-wrap:anywhere] lg:flex xl:px-12">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-gradient-to-br from-cyan-400 to-emerald-400 text-slate-950">
              <Navigation className="h-5 w-5" strokeWidth={2.2} />
            </span>
            <span className="text-lg font-semibold">NovaWay</span>
          </div>
        </div>
        <div className="max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">Trợ lý định tuyến thông minh</h2>
          <p className="mt-3 text-cyan-100/60">
            Theo dõi hành trình, phương tiện và cảnh báo an toàn trong một không gian điều hướng hiện
            đại.
          </p>
        </div>
        <p className="text-xs text-slate-500">NovaWay · Smart Route Preview</p>
      </div>

      {/* Cột phải: form login glass */}
      <main className="relative z-10 flex min-w-0 flex-1 basis-0 flex-col items-center justify-center px-3 py-6 sm:px-6 lg:px-8">
        <div className="w-full min-w-0 max-w-sm">
          {(passwordChanged || params.get('password') === 'changed') && <p role="status" className="mb-4 rounded-xl border border-emerald-400/30 p-3 text-sm text-emerald-100">Đã đổi mật khẩu. Hãy đăng nhập bằng mật khẩu mới.</p>}
          {params.get('registered') === '1' && <p role="status" className="mb-4 rounded-xl border border-emerald-400/30 p-3 text-sm text-emerald-100">Đã tạo tài khoản. Hãy đăng nhập để tiếp tục.</p>}
          {/* WEB-01: kiểm tra phiên cũ lỗi (không phải 401) thì báo ở đây; form
              bên dưới vẫn dùng được và token cũ chưa bị xoá. Trong lúc "Thử lại"
              đang chạy thì hiện trạng thái đang kiểm tra thay cho thông báo lỗi. */}
          {session.status === 'checking' && session.retrying && <SessionCheckProgress />}
          {session.status === 'error' && (
            <SessionCheckNotice
              failure={session.failure}
              onRetry={retrySessionCheck}
              onRelogin={endLocalSession}
            />
          )}
          {/* The form never leaves while this page is mounted, so only the
              entrance remains (WEB-12: follows reduced motion live). */}
          <Entrance className="w-full min-w-0" from={{ opacity: 0 }} duration={0.25}>
            <LoginForm onSubmit={handleSubmit} />
          </Entrance>
          <AccountNavigationLink to="/register" direction="forward" className="mt-4">Tạo tài khoản riêng</AccountNavigationLink>
        </div>
      </main>
    </div>
  );
}
