import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Entrance } from '@/components/common/Entrance';
import { useReducedMotionNow } from '@/contexts/motionPreferenceContext';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { iosSavedSignIn } from '@/services/iosSavedSignIn';

export interface LoginSubmitPayload {
  email: string;
  password: string;
  rememberOnDevice?: boolean;
}

interface LoginFormProps {
  onSubmit: (payload: LoginSubmitPayload) => Promise<void>;
}

export function LoginForm({ onSubmit }: LoginFormProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [canRemember, setCanRemember] = useState(false);
  const [remember, setRemember] = useState(false);
  const [savedEmail, setSavedEmail] = useState<string>();
  const [unlocking, setUnlocking] = useState(false);
  const [savedNotice, setSavedNotice] = useState('');
  const reducedMotion = useReducedMotionNow();

  useEffect(() => {
    let active = true;
    void iosSavedSignIn({ action: 'status' })?.then(result => {
      if (!active || !result.available) return;
      setCanRemember(true);
      setSavedEmail(result.email);
    }).catch(() => {});
    return () => { active = false; };
  }, []);

  async function fillSavedSignIn() {
    setSavedNotice('');
    setUnlocking(true);
    try {
      const result = await iosSavedSignIn({ action: 'read' });
      if (!result?.email || !result.password) throw new Error();
      setEmail(result.email);
      setPassword(result.password);
    } catch {
      setSavedNotice('Chưa mở khóa được tài khoản đã lưu. Bạn có thể đăng nhập bằng mật khẩu.');
    } finally {
      setUnlocking(false);
    }
  }

  async function forgetSavedSignIn() {
    try {
      const result = await iosSavedSignIn({ action: 'remove' });
      if (!result || result.saved !== false) throw new Error();
      setSavedEmail(undefined);
      setPassword('');
      setRemember(false);
      setSavedNotice('Đã xóa thông tin đăng nhập đã lưu trên iPhone.');
    } catch { setSavedNotice('Chưa xóa được tài khoản đã lưu. Vui lòng thử lại.'); }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await onSubmit({ email, password, rememberOnDevice: canRemember && remember });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Đã xảy ra lỗi. Vui lòng thử lại.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Entrance
      className="w-full min-w-0 rounded-2xl border border-cyan-400/20 bg-slate-900/60 p-4 shadow-[0_0_40px_rgba(34,211,238,0.12)] backdrop-blur-xl [overflow-wrap:anywhere] sm:p-6"
      from={{ opacity: 0, y: 16 }}
      duration={0.4}
    >
      <div className="mb-6">
        <h1 className="text-xl font-semibold text-white">Đăng nhập NovaWay</h1>
        <p className="mt-1 text-sm text-cyan-100/60">Truy cập không gian điều hướng thông minh</p>
      </div>

      {savedEmail && <div className="mb-4 grid gap-2">
        <Button type="button" variant="outline" disabled={unlocking || submitting}
          className="h-auto min-h-11 whitespace-normal text-left" onClick={() => void fillSavedSignIn()}>
          Dùng Face ID · {savedEmail}
        </Button>
        <button type="button" disabled={unlocking || submitting} className="min-h-11 justify-self-start text-sm text-cyan-200 underline"
          onClick={() => void forgetSavedSignIn()}>Quên tài khoản đã lưu</button>
      </div>}
      {savedNotice && <p role="status" className="mb-3 text-sm text-slate-300">{savedNotice}</p>}
      <form className="flex min-w-0 flex-col gap-4" onSubmit={handleSubmit}>
        <div className="flex flex-col gap-1.5">
          <label htmlFor="email" className="text-sm font-medium text-cyan-50/80">
            Email
          </label>
          <Input
            id="email"
            type="email"
            placeholder="demo@novaway.vn"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="username"
            className="h-auto min-h-11 border-white/10 bg-slate-950/60 py-2 text-base text-white placeholder:text-slate-500 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/30 md:text-base"
          />
        </div>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="password" className="text-sm font-medium text-cyan-50/80">
            Mật khẩu
          </label>
          <Input
            id="password"
            type="password"
            placeholder="••••••••"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="h-auto min-h-11 border-white/10 bg-slate-950/60 py-2 text-base text-white placeholder:text-slate-500 focus-visible:border-cyan-400/60 focus-visible:ring-cyan-400/30 md:text-base"
          />
        </div>

        {canRemember && <label className="flex min-h-11 items-center gap-3 text-sm text-cyan-50/90">
          <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)}
            className="size-5 shrink-0 accent-cyan-400" />
          Ghi nhớ tài khoản trên iPhone để điền bằng Face ID
        </label>}
        {error && <p className="min-w-0 text-sm font-medium text-red-400 [overflow-wrap:anywhere]">{error}</p>}

        {/* WEB-12: no hover/tap scaling while reduced motion applies (OS, live). */}
        <motion.div
          tabIndex={-1}
          whileHover={reducedMotion ? undefined : { scale: 1.01 }}
          whileTap={reducedMotion ? undefined : { scale: 0.98 }}
          transition={reducedMotion ? { duration: 0 } : undefined}
        >
          <Button
            type="submit"
            disabled={submitting || unlocking}
            className="mt-1 h-auto min-h-11 w-full whitespace-normal border-0 bg-gradient-to-r from-cyan-400 to-emerald-400 font-semibold text-slate-950 shadow-[0_0_20px_rgba(34,211,238,0.35)] [overflow-wrap:anywhere] hover:from-cyan-300 hover:to-emerald-300"
          >
            {submitting ? 'Đang đăng nhập...' : 'Đăng nhập'}
          </Button>
        </motion.div>

        <p className="mt-1 text-center text-xs text-slate-500">NovaWay · Trợ lý định tuyến thông minh</p>
      </form>
    </Entrance>
  );
}
