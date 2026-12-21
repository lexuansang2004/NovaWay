import { useEffect, useRef, useState } from 'react';
import { journeySecondary } from '@/components/JourneyCard';
import { microphonePermission } from '@/services/assistantSpeechInput';

export function MicrophonePermission() {
  const [state, setState] = useState('unknown');
  const sequence = useRef(0);
  const pending = useRef(false);
  async function check(request: boolean) {
    if (pending.current) return;
    const id = ++sequence.current;
    if (request) { pending.current = true; setState('pending'); }
    const result = await microphonePermission(request);
    if (request) pending.current = false;
    if (id === sequence.current) setState(result);
  }
  useEffect(() => {
    const refresh = () => { if (!document.hidden) void check(false); };
    refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => { sequence.current++; document.removeEventListener('visibilitychange', refresh); };
  }, []);
  return <section aria-label="Quyền micro" className="space-y-2 rounded-xl border border-cyan-300/25 bg-slate-950/60 p-3">
    <h3 className="font-semibold text-cyan-100">Micro · Tùy chọn</h3>
    <p className="text-sm">Dùng giọng nói để hỏi Nano trong chuyến đi. Âm thanh được xử lý trên thiết bị và không lưu lại. Cấp quyền ở đây chưa bật chế độ nghe.</p>
    <p role="status" className="text-sm text-cyan-100">{state === 'granted' ? 'Đã cấp quyền micro.' :
      state === 'denied' ? 'Micro bị chặn. Mở Cài đặt của NovaWay hoặc quyền trang web để cho phép.' :
      state === 'pending' ? 'Đang kiểm tra micro…' :
      state === 'unavailable' ? 'Chưa truy cập được micro. Hãy kiểm tra thiết bị hoặc cập nhật ứng dụng.' :
      'Bạn có thể cấp quyền sau.'}</p>
    <button type="button" className={journeySecondary} disabled={state === 'pending'}
      onClick={() => void check(state !== 'granted')}>{state === 'granted' ? 'Kiểm tra lại micro' : 'Cấp quyền micro'}</button>
  </section>;
}
