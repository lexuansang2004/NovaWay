import { Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { PersonalProfilePanel } from '@/components/account/PersonalProfilePanel';
import { ArrowLeft, ArrowUpRight, KeyRound, ScanFace } from 'lucide-react';

// ACCOUNT-P01 extends the email-only view with a separate private profile API.
// The account key destroys the previous user's draft on a session switch.
export default function AccountProfilePage() {
  const { user } = useAuth();

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-3xl flex-col gap-6 px-3 py-6 sm:px-6 lg:px-8">
      <h1 className="text-2xl font-semibold text-white [overflow-wrap:anywhere]">Hồ sơ cá nhân</h1>

      <dl className="min-w-0 rounded-2xl border border-cyan-400/20 bg-slate-900/50 p-4 sm:p-6">
        <dt className="text-sm font-medium text-slate-400">Email đăng nhập</dt>
        <dd className="mt-1 min-w-0 text-base text-white [overflow-wrap:anywhere]">{user?.email}</dd>
      </dl>

      {user && <PersonalProfilePanel key={user.id} />}

      <div role="group" aria-label="Thao tác tài khoản" className="grid min-w-0 gap-3 sm:grid-cols-2">
        {[
          { to: '/account/driver', title: 'Nhận diện tài xế', detail: 'Quản lý mẫu nhận diện của bạn', Icon: ScanFace },
          { to: '/account/password', title: 'Đổi mật khẩu', detail: 'Cập nhật mật khẩu đăng nhập', Icon: KeyRound },
        ].map(({ to, title, detail, Icon }) => <Link key={to} to={to} aria-label={title}
          className="group flex min-h-20 min-w-0 items-center gap-3 rounded-2xl border border-cyan-300/20 bg-slate-900/60 p-4 no-underline transition-colors hover:border-cyan-300/60 hover:bg-cyan-400/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl border border-cyan-300/15 bg-cyan-400/10 text-cyan-300"><Icon aria-hidden="true" className="size-5" /></span>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]"><span className="block font-medium text-cyan-100">{title}</span><span className="mt-1 block text-sm text-slate-400">{detail}</span></span>
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-slate-500 group-hover:text-cyan-300" />
        </Link>)}
      </div>

      <Link
        to="/dashboard"
        className="inline-flex min-h-11 w-fit max-w-full items-center gap-2 rounded-xl border border-cyan-400/30 px-4 py-2 text-sm font-medium text-cyan-200 no-underline [overflow-wrap:anywhere] hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
      >
        <ArrowLeft aria-hidden="true" className="size-4 shrink-0" />
        Về Dashboard
      </Link>
    </div>
  );
}
