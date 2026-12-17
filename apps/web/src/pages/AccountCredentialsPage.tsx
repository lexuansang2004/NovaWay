import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AccountNavigationLink } from '@/components/account/AccountNavigationLink';
import { ApiError } from '@/lib/apiClient';
import { changeAccountPassword, markPasswordChanged, registerAccount, UncertainAccountChangeError, validNewPassword } from '@/services/accountService';
import { endLocalSession } from '@/services/authSession';
import { useAuth } from '@/contexts/AuthContext';

export function PasswordPage() {
  const { user } = useAuth();
  return <AccountCredentialsPage key={user?.id} mode="password" />;
}

export default function AccountCredentialsPage({ mode }: { mode: 'register' | 'password' }) {
  const register = mode === 'register', navigate = useNavigate();
  const [email, setEmail] = useState('sang@novaway.local'), [current, setCurrent] = useState('');
  const [next, setNext] = useState(''), [confirmation, setConfirmation] = useState('');
  const [busy, setBusy] = useState(false), [unknown, setUnknown] = useState(false), [created, setCreated] = useState(false), [message, setMessage] = useState('');
  const pending = useRef<AbortController | null>(null), alive = useRef(false);
  useLayoutEffect(() => { alive.current = true; return () => { alive.current = false; pending.current?.abort(); }; }, []);
  const valid = validNewPassword(next) && next === confirmation && (register ? email.trim().length > 0 : current.length > 0 && next !== current);
  const input = 'min-h-11 min-w-0 rounded-lg border border-slate-600 bg-slate-950 px-3 py-2 text-white focus-visible:outline-2 focus-visible:outline-cyan-300';
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (!valid || pending.current || unknown) return;
    const c = new AbortController(); pending.current = c; setBusy(true); setMessage('Đang xử lý…');
    try {
      if (register) await registerAccount(email.trim(), next, c.signal); else await changeAccountPassword(current, next, c.signal);
      if (!alive.current || c.signal.aborted) return;
      if (register) { setCreated(true); setMessage('Đã tạo tài khoản. Bạn có thể đăng nhập bằng thông tin vừa chọn.'); }
      else { markPasswordChanged(); endLocalSession(); navigate('/login', { replace: true }); }
    } catch (error) {
      if (!alive.current || c.signal.aborted) return;
      if (!register && error instanceof ApiError && error.status === 401) { endLocalSession(); navigate('/login', { replace: true }); return; }
      setUnknown(error instanceof UncertainAccountChangeError);
      setMessage(error instanceof ApiError || error instanceof Error ? error.message : 'Chưa xử lý được yêu cầu.');
    } finally {
      if (pending.current === c) pending.current = null;
      if (alive.current) { setBusy(false); setCurrent(''); setNext(''); setConfirmation(''); }
    }
  }
  return <div className={`mx-auto flex w-full min-w-0 max-w-2xl flex-col gap-5 px-3 py-7 text-slate-100 sm:px-6 ${register ? 'min-h-dvh justify-center' : ''}`}>
    <h1 className="text-2xl font-semibold">{register ? 'Tạo tài khoản NovaWay' : 'Đổi mật khẩu'}</h1>
    <p className="text-sm text-slate-400">{register ? 'Bạn tự chọn mật khẩu riêng. Đăng ký không bật camera hoặc bắt đầu chuyến đi.' : 'Sau khi đổi, các phiên đăng nhập cũ sẽ bị thu hồi. Bạn cần đăng nhập lại; chuyến đi đang có không tự kết thúc.'}</p>
    {!created && <form onSubmit={e => void submit(e)} aria-label={register ? 'Đăng ký tài khoản' : 'Đổi mật khẩu tài khoản'} aria-busy={busy} className="flex min-w-0 flex-col gap-4 rounded-2xl border border-cyan-400/20 bg-slate-900 p-4 sm:p-6">
      {register ? <label className="flex min-w-0 flex-col gap-2">Email đăng nhập<input type="email" autoComplete="username" required maxLength={255} disabled={busy || unknown} className={input} value={email} onChange={e => setEmail(e.target.value)} /></label>
        : <label className="flex min-w-0 flex-col gap-2">Mật khẩu hiện tại<input type="password" autoComplete="current-password" required maxLength={128} disabled={busy || unknown} className={input} value={current} onChange={e => setCurrent(e.target.value)} /></label>}
      <label className="flex min-w-0 flex-col gap-2">{register ? 'Mật khẩu' : 'Mật khẩu mới'}<input type="password" autoComplete="new-password" required maxLength={72} disabled={busy || unknown} className={input} value={next} onChange={e => setNext(e.target.value)} aria-describedby="password-rules" /></label>
      <p id="password-rules" className="text-xs text-slate-400">Ít nhất 8 ký tự, tối đa 72 byte UTF-8; mật khẩu có dấu có thể dùng nhiều byte hơn. Hãy giữ mật khẩu riêng, không gửi qua chat.</p>
      <label className="flex min-w-0 flex-col gap-2">{register ? 'Xác nhận mật khẩu' : 'Xác nhận mật khẩu mới'}<input type="password" autoComplete="new-password" required maxLength={72} disabled={busy || unknown} className={input} value={confirmation} onChange={e => setConfirmation(e.target.value)} /></label>
      {confirmation && confirmation !== next && <p className="text-sm text-amber-200">Hai lần nhập mật khẩu chưa khớp.</p>}
      {!register && current && next === current && <p className="text-sm text-amber-200">Mật khẩu mới cần khác mật khẩu hiện tại.</p>}
      <button type="submit" disabled={!valid || busy || unknown} className="min-h-11 rounded-xl bg-cyan-300 px-4 py-3 font-semibold text-slate-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-50">{busy ? 'Đang xử lý…' : register ? 'Tạo tài khoản' : 'Đổi mật khẩu và đăng nhập lại'}</button>
    </form>}
    <p role="status" aria-label="Trạng thái tài khoản" aria-live="polite" className="min-h-6 [overflow-wrap:anywhere]">{message}</p>
    {unknown && <p className="text-sm text-amber-200">Kết quả có thể đã được lưu. Hãy đăng nhập với mật khẩu mới để kiểm tra; nếu chưa được, thử mật khẩu cũ.</p>}
    {register || unknown ? <AccountNavigationLink to={register && created ? '/login?registered=1' : '/login'} onClick={() => endLocalSession()}>Về đăng nhập</AccountNavigationLink>
      : <AccountNavigationLink to="/account/profile">Về hồ sơ cá nhân</AccountNavigationLink>}
  </div>;
}
