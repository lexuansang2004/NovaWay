import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { captureNano, hasNativeNano, nanoUsesLocalDecoder, prepareNano } from './assistantSpeechInput';
import { NanoBrain } from './nanoBrain';
import { type AssistantAnswer, type DrivingIntent } from './drivingAssistant';
import { runNanoConversation, type NanoConversationPort, type NanoPhase } from './nanoConversation';
import type { useJourneyVoice } from './useJourneyVoice';

const errors = {
  'native-denied': 'Hãy cấp quyền Micro và Nhận dạng giọng nói cho NovaWay trong Cài đặt iPhone.',
  'native-unavailable': 'Thiết bị chưa hỗ trợ nhận dạng Hey Nano và tiếng Việt tại thiết bị.',
  'update-required': 'Cần cài bản iOS hỗ trợ Hey Nano.',
  'check-failed': 'Chưa mở được micro Nano. Hãy thử lại khi đã dừng xe.',
  'voice-unavailable': 'Thiết bị chưa có giọng đọc tiếng Việt tại chỗ cho Nano.',
};

export function useNano(scope: string | null, context: object,
  voice: Pick<ReturnType<typeof useJourneyVoice>, 'available' | 'listenAssistant' | 'speakNano' | 'unlockNano'>,
  ask: (intent: DrivingIntent) => AssistantAnswer, welcomePlaying: () => boolean) {
  const [phase, setPhase] = useState<NanoPhase | 'off' | 'preparing'>('off');
  const [message, setMessage] = useState('');
  const [,refresh] = useReducer((n:number)=>n+1,0);
  const brain = useMemo(()=>new NanoBrain(scope,refresh),[scope]);
  const session = useRef<{ scope: string; controller: AbortController } | null>(null);
  const current = useRef({ scope, context, voice, ask, welcomePlaying });
  current.current = { scope, context, voice, ask, welcomePlaying };

  function stop() {
    brain.cancel();
    const previous = session.current;
    session.current = null;
    previous?.controller.abort();
    setPhase('off');
  }

  useEffect(() => {
    setPhase('off');
    setMessage('');
    const suspend = () => { if (document.hidden) {brain.reset();stop();refresh();} };
    const hide = () => {brain.reset();stop();refresh();};
    window.addEventListener('pagehide', hide);
    document.addEventListener('visibilitychange', suspend);
    return () => {
      const owner = session.current;
      if (owner && owner.scope === scope) { session.current = null; owner.controller.abort(); }
      brain.reset();
      window.removeEventListener('pagehide', hide);
      document.removeEventListener('visibilitychange', suspend);
    };
  }, [scope,brain]);

  async function enable() {
    if (!scope || session.current || document.hidden) return;
    voice.unlockNano();
    const owner = { scope, controller: new AbortController() };
    session.current = owner;
    setMessage('');
    setPhase('preparing');
    const signal = owner.controller.signal;
    const owns = () => session.current === owner && current.current.scope === scope && !signal.aborted;
    const close = (message: string) => {
      if (owns()) { stop(); setMessage(message); }
    };
    const capture: NanoConversationPort['capture'] = async (mode, lifecycle, milliseconds) => {
      if (!owns() || lifecycle.aborted || document.hidden) return 'interrupted';
      if (!current.current.voice.available) return 'unavailable';
      if (current.current.welcomePlaying()) return 'busy';
      const input = new AbortController();
      const interrupt = () => input.abort();
      const release = current.current.voice.listenAssistant(interrupt);
      if (!release) return 'busy';
      if (mode === 'question') setPhase('question');
      lifecycle.addEventListener('abort', interrupt, { once: true });
      try {
        const result = await captureNano(mode, input.signal, milliseconds);
        if (owns() && result === 'retry') setMessage('Micro hoặc nhận dạng giọng nói đang bận. Nano đang thử lại.');
        return result;
      }
      finally { lifecycle.removeEventListener('abort', interrupt); release(); }
    };

    try {
      const capability = await prepareNano();
      if (!owns()) return;
      if (capability !== 'available') { close(errors[capability]); return; }
      if (!current.current.voice.available) { close(errors['voice-unavailable']); return; }
      const result = await runNanoConversation({
        suggest: true,
        localDecode: nanoUsesLocalDecoder(),
        capture,
        say: async (...args) => {
          const ok = await current.current.voice.speakNano(...args);
          if (owns()) setMessage(ok ? '' : 'Âm thanh bị ngắt. Nano sẽ tiếp tục nghe khi có thể.');
          return ok;
        },
        answer: async query => {
          const ownerContext=current.current.context;
          const {answer}=await brain.resolve(query,i=>current.current.ask(i));
          return {text:answer.text,expires:answer.evidence?.expiresAt??undefined,
            isCurrent:()=>owns() && !document.hidden && current.current.context===ownerContext};
        },
        setPhase: next => { if (owns()) setPhase(next); },
      }, signal);
      close(result === 'unavailable' ? errors['check-failed'] : '');
    } catch { close(errors['check-failed']); }
  }

  return { brain, available: hasNativeNano(), phase, message, enable, stop };
}

export const nanoLabel: Record<NanoPhase | 'off' | 'preparing', string> = {
  off: 'Nano đang tắt', preparing: 'Đang kiểm tra micro', standby: 'Đang chờ Hey Nano',
  decoding: 'Đang xử lý', waiting: 'Chờ micro',
  farewell: 'Nano chào tạm biệt', speaking: 'Nano đang trả lời', question: 'Đang nghe câu hỏi',
};
