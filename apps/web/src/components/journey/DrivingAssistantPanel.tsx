import { NANO_GREETING } from '@/services/nanoConversation';
import nanoKitten from './nano-kitten.png';
import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { Mic, Volume2 } from 'lucide-react';
import { journeySecondary } from '@/components/JourneyCard';
import { changes, concise, settingsText, type Change, type NanoBrain } from '@/services/nanoBrain';
import { assistantChoices, type AssistantAnswer, type DrivingIntent } from '@/services/drivingAssistant';
import { createLocalRecognition, installLocalRecognition, localRecognitionStatus, requestNativeRecognitionPermission, type AssistantRecognition, type LocalRecognitionStatus } from '@/services/assistantSpeechInput';
import type { useJourneyVoice } from '@/services/useJourneyVoice';
import { nanoLabel, type useNano } from '@/services/useNano';

type Voice = Pick<ReturnType<typeof useJourneyVoice>, 'enabled' | 'available' | 'speakAssistant' | 'cancelAssistant' | 'listenAssistant'>;
interface Recording {
  api: AssistantRecognition;
  release: () => void;
  timer: ReturnType<typeof setTimeout>;
  finishing: boolean;
}

function releaseRecording(recording: Recording) {
  clearTimeout(recording.timer);
  recording.release();
  recording.api.onresult = null;
  recording.api.onerror = null;
  recording.api.onend = null;
  try { recording.api.abort(); } catch { /* The browser may already have stopped. */ }
}

const qualityLabels = {
  measured: 'Đo từ thiết bị', estimated: 'Ước tính', reported: 'Theo nguồn', verified: 'Đã xác minh', experimental: 'Thử nghiệm',
};

const speechUnavailableText: Partial<Record<LocalRecognitionStatus, string>> = {
  'no-local-api': 'Môi trường đang mở NovaWay chưa hỗ trợ nhận dạng giọng nói trên thiết bị.',
  'native-unavailable': 'iPhone này chưa hỗ trợ nhận dạng tiếng Việt tại thiết bị cho NovaWay.',
  'native-denied': 'Hãy bật quyền Micro và Nhận dạng giọng nói cho NovaWay trong Cài đặt iPhone.',
  unavailable: 'Chưa có nhận dạng tiếng Việt trên thiết bị này.',
  blocked: 'Trình duyệt đang chặn quyền dùng micro hoặc nhận dạng trên thiết bị.',
  'check-failed': 'Chưa kiểm tra được nhận dạng giọng nói trên thiết bị.',
};

export function DrivingAssistantPanel(props: {
  scope: object; now: number; voice: Voice; ask: (intent: DrivingIntent) => AssistantAnswer; welcomePlaying: () => boolean;
  nano: ReturnType<typeof useNano>;
}) {
  const [open, setOpen] = useState(false);
  return <details className="rounded-xl border border-cyan-300/20 bg-slate-900/60"
    onToggle={event => setOpen(event.currentTarget.open)}>
    <summary className="cursor-pointer rounded-xl px-3 py-3 font-semibold text-cyan-100 focus-visible:outline-2 focus-visible:outline-cyan-200">
      Trợ lý lái xe
    </summary>
    {open && <AssistantControls {...props} />}
  </details>;
}

function AssistantControls({ scope, now, voice, ask, welcomePlaying, nano }: Parameters<typeof DrivingAssistantPanel>[0]) {
  const sequence = useRef(0);
  const brain = nano.brain;
  useLayoutEffect(()=>()=>{sequence.current++;},[brain,scope]);
  const queryId = useId();
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ scope: object; intent?: DrivingIntent; answer: AssistantAnswer } | null>(null);
  const [consent, setConsent] = useState(false);
  const [capability, setCapability] = useState<LocalRecognitionStatus | 'checking' | 'downloading' | 'authorizing'>('checking');
  const [listening, setListening] = useState(false);
  const [message, setMessage] = useState('');
  const active = useRef<Recording | null>(null);
  const permissionCheck = useRef(0);
  const current = useRef({ scope, ask, voice, consent, welcomePlaying });
  const cancelSpeech = voice.cancelAssistant;
  useLayoutEffect(() => { current.current = { scope, ask, voice, consent, welcomePlaying }; });
  useLayoutEffect(() => {
    setResult(null);
    setQuery('');
    setConsent(false);
    setListening(false);
    setMessage('');
    return () => {
      permissionCheck.current++;
      const recording = active.current;
      active.current = null;
      if (recording) releaseRecording(recording);
      cancelSpeech();
    };
  }, [scope, cancelSpeech]);
  useEffect(() => {
    if (!consent) return;
    setCapability('checking');
    const attempt = ++permissionCheck.current;
    void localRecognitionStatus().then(status => { if (permissionCheck.current === attempt) setCapability(status); });
    return () => { permissionCheck.current++; };
  }, [consent, scope]);
  useEffect(() => {
    const onHidden = () => {
      if (document.hidden) {
        const recording = active.current;
        active.current = null;
        if (recording) {
          releaseRecording(recording);
          setListening(false);
          setMessage('Đã dừng micro khi rời màn hình.');
        }
        cancelSpeech();
      }
    };
    document.addEventListener('visibilitychange', onHidden);
    return () => document.removeEventListener('visibilitychange', onHidden);
  }, [cancelSpeech]);

  function endRecording(announcement?: string) {
    const recording = active.current;
    if (!recording) return;
    active.current = null;
    releaseRecording(recording);
    setListening(false);
    if (announcement) setMessage(announcement);
  }

  function readAnswer(response: AssistantAnswer, owner: object, intent: DrivingIntent) {
    const valid = () => {
      if (current.current.scope !== owner || document.hidden) return false;
      const fresh = concise(current.current.ask(intent),!!brain.preferences?.brief);
      return fresh.text === response.text && fresh.status === response.status &&
        fresh.evidence?.source === response.evidence?.source;
    };
    const said = current.current.voice.speakAssistant(response.text, response.evidence?.expiresAt ?? Infinity,
      valid);
    if (!said) setMessage('Chưa phát được giọng. Bạn có thể đọc câu trả lời trên màn hình.');
  }

  function reply(intent: DrivingIntent, read = false) {
    endRecording();
    cancelSpeech();
    const snapshot = current.current;
    sequence.current++;
    brain.cancel();
    brain.remember(intent);
    const answer = concise(snapshot.ask(intent),!!brain.preferences?.brief);
    setQuery('');
    setMessage('');
    setResult({ scope: snapshot.scope, intent, answer });
    if (read && snapshot.voice.enabled && snapshot.voice.available) readAnswer(answer, snapshot.scope, intent);
  }

  async function resolveText(text:string,read=false) {
    endRecording();
    cancelSpeech();
    const id=++sequence.current;
    setResult(null);setQuery('');setMessage('Đang xử lý…');
    const resolved=await brain.resolve(text.trim(),i=>current.current.ask(i));
    if(id!==sequence.current||document.hidden||current.current.scope!==scope)return;
    setMessage('');
    setResult({scope,...resolved});
    if(read && current.current.voice.enabled && current.current.voice.available){
      if(resolved.intent)readAnswer(resolved.answer,scope,resolved.intent);
      else current.current.voice.speakAssistant(resolved.answer.text,Date.now()+8000,()=>sequence.current===id&&!document.hidden);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (query.trim()) void resolveText(query);
  }

  function stopAndRecognize() {
    const recording = active.current;
    if (!recording || recording.finishing) return;
    recording.finishing = true;
    clearTimeout(recording.timer);
    try {
      recording.api.stop();
      if (active.current === recording) {
        setMessage('Đang nhận dạng trên thiết bị…');
        recording.timer = setTimeout(() => endRecording('Chưa nhận được lời nói. Bạn có thể thử lại.'), 12000);
      }
    } catch { endRecording('Chưa nhận được lời nói. Bạn có thể thử lại.'); }
  }

  function startRecording() {
    if (!consent || capability !== 'available' || document.hidden || active.current) return;
    if (welcomePlaying()) { setMessage('Hãy đợi lời chào đọc xong rồi thử lại.'); return; }
    let api: AssistantRecognition | null;
    try { api = createLocalRecognition(); } catch { api = null; }
    if (!api) { setCapability('no-local-api'); return; }
    const release = voice.listenAssistant(() => endRecording('Đã dừng micro để phát lời chỉ dẫn hoặc cảnh báo.'));
    if (!release) { setMessage('Hãy đợi giọng NovaWay đọc xong rồi thử lại.'); return; }
    const recording = { api, release, finishing: false, timer: setTimeout(stopAndRecognize, 6000) };
    active.current = recording;
    setListening(true);
    setMessage('Đang nghe. Bấm lại khi đã nói xong.');
    api.onresult = event => {
      if (active.current !== recording || current.current.scope !== scope || !current.current.consent || document.hidden) return;
      const item = event.results[event.resultIndex];
      if (item?.isFinal && typeof item[0]?.transcript === 'string') void resolveText(item[0].transcript, true);
    };
    api.onerror = event => {
      if (active.current !== recording) return;
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        endRecording('Micro bị chặn. Hãy kiểm tra quyền micro và nhận dạng giọng nói trong Cài đặt.');
      } else {
        endRecording(event.error === 'interrupted' ? 'Đã dừng micro khi audio bị gián đoạn.'
          : 'Chưa nhận được lời nói trên thiết bị. Bạn có thể dùng các nút hoặc nhập chữ.');
      }
    };
    api.onend = () => {
      if (active.current === recording) endRecording('Chưa nhận được lời nói. Bạn có thể thử lại.');
    };
    try { api.start(); }
    catch { endRecording('Chưa mở được micro. Hãy kiểm tra quyền trên thiết bị.'); }
  }

  function downloadLanguage() {
    if (!consent || capability !== 'downloadable' || document.hidden) return;
    const attempt = ++permissionCheck.current;
    setCapability('downloading');
    setMessage('');
    void installLocalRecognition().then(status => {
      if (permissionCheck.current !== attempt || current.current.scope !== scope || !current.current.consent) return;
      setCapability(status);
      if (status !== 'available') setMessage('Chưa tải được gói tiếng Việt. Bạn có thể thử lại hoặc nhập chữ.');
    });
  }

  function authorizeNativeMic() {
    if (!consent || capability !== 'native-permission' || document.hidden) return;
    const attempt = ++permissionCheck.current;
    setCapability('authorizing');
    void requestNativeRecognitionPermission().then(status => {
      if (permissionCheck.current === attempt && current.current.scope === scope && current.current.consent) setCapability(status);
    });
  }

  const shown = result?.scope === scope ? result : null;
  const response = shown?.answer;
  const expired = response?.evidence?.expiresAt != null && response.evidence.expiresAt <= now;
  const speechUnavailable = capability === 'checking' || capability === 'downloading' || capability === 'authorizing' ? undefined : speechUnavailableText[capability];
  const iphone = /iPhone|iPod|iPad/i.test(navigator.userAgent);
  const nanoActive = nano.phase !== 'off';
  return <div className="space-y-3 border-t border-cyan-300/15 p-3" data-testid="driving-assistant">
    <p className="text-xs text-slate-300">Khi bật giọng chỉ đường, NovaWay tự đọc tóm tắt tuyến. Dùng các câu hỏi dưới đây khi đã dừng xe.</p>
    <div className="flex items-center gap-3">
      <img src={nanoKitten} alt="Mèo Nano" className="size-16 shrink-0 object-contain" draggable={false} />
      <div><strong className="text-cyan-100">Nano</strong><p className="text-xs text-slate-300">Trợ lý chuyến đi</p></div>
    </div>
    {!nanoActive && voice.enabled && voice.available && <button type="button" className={journeySecondary + ' px-3 text-xs'}
      onClick={() => { endRecording(); voice.speakAssistant(NANO_GREETING, Date.now() + 4000, () => !document.hidden); }}>
      Nghe thử giọng Nano
    </button>}
    <NanoSettings brain={brain} />
    {nano.available && <div className="space-y-2 rounded-lg border border-cyan-300/20 bg-slate-950/70 p-3">
      <button type="button" className={journeySecondary + ' gap-2 px-3 text-xs'} aria-pressed={nanoActive}
        onClick={() => {
          if (nanoActive) nano.stop();
          else { endRecording(); setConsent(false); void nano.enable(); }
        }}><Mic aria-hidden="true" className="size-4" />{nanoActive ? 'Tắt Hey Nano' : 'Bật Hey Nano'}</button>
      <p className="text-xs text-slate-300">Nhận dạng trên thiết bị trong chuyến đang mở. Khi bật AI, câu chưa hiểu sẽ được gửi dưới dạng chữ.</p>
      <p role="status" className="flex items-center gap-2 text-xs text-cyan-100">
        {nano.message || nanoLabel[nano.phase]}
      </p>
    </div>}
    <div className="flex flex-wrap gap-1.5" aria-label="Câu hỏi nhanh">
      {assistantChoices.map(choice => <button key={choice.intent} type="button" onClick={() => reply(choice.intent)}
        className={journeySecondary + ' px-2.5 py-1.5 text-xs'}>{choice.label}</button>)}
    </div>
    <form onSubmit={submit} className="flex flex-wrap items-end gap-2">
      <div className="min-w-36 flex-1">
        <label htmlFor={queryId} className="mb-1 block text-xs text-slate-300">Hỏi về chuyến đi</label>
        <input id={queryId} className="w-full rounded-lg border border-slate-600 bg-slate-950 px-2.5 py-2 text-base focus-visible:outline-2 focus-visible:outline-cyan-200"
          value={query} maxLength={120} onChange={event => setQuery(event.target.value)} />
      </div>
      <button type="submit" className={journeySecondary + ' px-3'} disabled={!query.trim()}>Hỏi</button>
    </form>
    {response && <div className="space-y-1 rounded-lg bg-slate-950/70 p-3" aria-live="polite" data-testid="driving-assistant-result"
      data-status={expired ? 'UNKNOWN' : response.status}>
      <p className="text-sm text-white">{expired ? 'Dữ liệu đã cũ. Hãy hỏi lại để cập nhật.' : response.text}</p>
      {!expired && response.evidence && <p className="text-xs text-slate-300">
        {response.evidence.source} · {qualityLabels[response.evidence.quality]}
      </p>}
      {!expired && shown.intent && voice.enabled && voice.available && <button type="button" className={journeySecondary + ' mt-1 gap-2 px-3 text-xs'}
        onClick={() => reply(shown.intent!, true)}>
        <Volume2 aria-hidden="true" className="size-4" />Đọc câu trả lời
      </button>}
    </div>}
    <div className="space-y-2 border-t border-slate-700 pt-3">
      <label className="flex min-h-11 items-center gap-2 text-xs text-slate-200">
        <input type="checkbox" checked={consent} disabled={nanoActive} className="size-4 shrink-0 accent-cyan-300" onChange={event => {
          setConsent(event.target.checked);
          endRecording();
          setMessage('');
        }} />Cho phép micro cho phiên này, xử lý trên thiết bị
      </label>
      {consent && capability === 'available' && <button type="button" className={journeySecondary + ' gap-2 px-3 text-xs'} aria-pressed={listening}
        onClick={listening ? stopAndRecognize : startRecording}><Mic aria-hidden="true" className="size-4" />{listening ? 'Kết thúc nói' : 'Bấm để nói'}</button>}
      {consent && capability === 'downloadable' && <button type="button" className={journeySecondary + ' px-3 text-xs'}
        onClick={downloadLanguage}>Tải gói nhận dạng tiếng Việt</button>}
      {consent && capability === 'native-permission' && <button type="button" className={journeySecondary + ' px-3 text-xs'}
        onClick={authorizeNativeMic}>Cấp quyền mic trên iPhone</button>}
      {consent && capability === 'authorizing' && <p role="status" className="text-xs text-slate-300">Đang chờ cấp quyền trong iOS…</p>}
      {consent && (capability === 'checking' || capability === 'downloading') && <p className="text-xs text-slate-300">
        {capability === 'checking' ? 'Đang kiểm tra nhận dạng tiếng Việt…' : 'Trình duyệt đang tải gói tiếng Việt…'}
      </p>}
      {consent && speechUnavailable && <div className="space-y-1 text-xs text-slate-300" aria-live="polite">
        <p>{speechUnavailable} Bạn có thể dùng câu hỏi nhanh hoặc nhập chữ.</p>
        {iphone && <p>Khi đã dừng xe, có thể dùng nút đọc chính tả trên bàn phím iPhone trong ô “Hỏi về chuyến đi”.</p>}
      </div>}
      {message && <p role="status" className="text-xs text-slate-300">{message}</p>}
    </div>
  </div>;
}


function NanoSettings({brain}:{brain:NanoBrain}) {
  const [pending,select]=useState<Change|null>(null);
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);
  const change=pending??brain.proposed;
  async function load(value?:Change){
    setBusy(true);setNotice('');
    const ok=await brain.settings(value);
    setBusy(false);
    if(ok)select(null);
    setNotice(ok?(value?'Đã cập nhật bộ nhớ.':''):'Không kết nối được bộ nhớ Nano.');
  }
  return <details className="rounded-lg border border-cyan-300/20 p-3 text-sm">
    <summary className="cursor-pointer text-cyan-100">AI và bộ nhớ Nano</summary>
    <p className="my-2 text-xs">Chỉ thao tác khi đã dừng xe. Sở thích gắn với tài khoản cho tới khi bạn xóa.</p>
    {!brain.preferences ? <button type="button" className={journeySecondary} disabled={busy} onClick={()=>void load()}>Xem cài đặt Nano</button> :
      <div className="space-y-2">
        {brain.provider ? <>
          <p className="text-xs">Khi bật, câu hỏi chưa hiểu (kể cả lời nói chuyển thành chữ) và tối đa 4 chủ đề gần nhất được gửi tới {brain.provider==='gemini'?'Google Gemini':'OpenAI'}. Không đọc thông tin riêng tư. Tự tắt khi rời chuyến hoặc ẩn ứng dụng.</p>
          <button className={journeySecondary} type="button" aria-pressed={brain.enabled} onClick={()=>brain.toggle()}>{brain.enabled?'Tắt AI trực tuyến':'Đồng ý bật AI trực tuyến'}</button>
        </> : <p>Hiện chỉ có xử lý tại máy.</p>}
        <p>{settingsText(brain.preferences)}</p>
        {change ? <div className="space-y-1">
          <p>{changes[change]}{change==='major'?' (chỉ ghi nhớ, không tự đổi tuyến)':''}?</p>
          <button type="button" className={journeySecondary} disabled={busy} onClick={()=>void load(change)}>Xác nhận</button>
          <button type="button" className={journeySecondary} disabled={busy} onClick={()=>{select(null);brain.proposed=null;setNotice('Đã hủy.')}}>Hủy</button>
        </div> : <div className="flex flex-wrap gap-2">
          {([brain.preferences.brief?'normal':'brief','major','clear'] as Change[]).map(c=>
            <button key={c} type="button" className={journeySecondary} onClick={()=>{setNotice('');select(c)}}>{changes[c]}</button>)}
        </div>}
      </div>}
    <p role="status">{busy?'Đang tải…':notice}</p>
  </details>
}
