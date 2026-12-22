interface RecognitionResult {
  readonly isFinal: boolean;
  readonly 0?: { readonly transcript: string };
}

export interface AssistantRecognition {
  processLocally: boolean;
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { resultIndex: number; results: ArrayLike<RecognitionResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type LocalOptions = { langs: string[]; processLocally: true };
interface RecognitionConstructor {
  new(): AssistantRecognition;
  available?(options: LocalOptions): Promise<string>;
  install?(options: LocalOptions): Promise<boolean>;
}

const language = 'vi-VN';
const localOptions: LocalOptions = { langs: [language], processLocally: true };
export type LocalRecognitionStatus = 'available' | 'downloadable' | 'unavailable' | 'no-local-api' | 'blocked' | 'check-failed'
  | 'native-permission' | 'native-denied' | 'native-unavailable';

type NativeAction = 'mic-status' | 'mic-request' | 'status' | 'prepare' | 'start' | 'stop' | 'abort' | 'nano-status' | 'nano-prepare' | 'nano-wake' | 'nano-question';
type NativeReply = { state?: unknown; transcript?: unknown; error?: unknown; wake?: unknown; nano?: unknown; localDecode?: unknown; captured?: unknown };
interface NativeChannel {
  postMessage(request: { action: NativeAction; id?: string; timeoutMs?: number }): Promise<unknown>;
}

function nativeSpeechChannel() {
  const browser = window as Window & { webkit?: { messageHandlers?: { novaWayAssistantSpeech?: NativeChannel } } };
  const channel = browser.webkit?.messageHandlers?.novaWayAssistantSpeech;
  return typeof channel?.postMessage === 'function' ? channel : undefined;
}

async function nativeMessage(channel: NativeChannel, action: NativeAction, id?: string, timeoutMs?: number): Promise<NativeReply> {
  const reply = await channel.postMessage({ action, ...(id && { id }), ...(timeoutMs && { timeoutMs }) });
  return reply && typeof reply === 'object' ? reply : {};
}

export const hasNativeNano = () => window.isSecureContext && !!nativeSpeechChannel();
export type NanoCapability = 'available' | 'native-denied' | 'native-unavailable' | 'update-required' | 'check-failed';
let localDecode = false;
export const nanoUsesLocalDecoder = () => localDecode;
export async function prepareNano(): Promise<NanoCapability> {
  const channel = hasNativeNano() && nativeSpeechChannel();
  if (!channel) return 'update-required';
  let status: NativeReply;
  try { status = await nativeMessage(channel, 'nano-status'); }
  catch { return 'update-required'; }
  if (status.nano !== true) return 'update-required';
  try {
    if (status.state === 'native-permission') status = await nativeMessage(channel, 'nano-prepare');
    localDecode = status.localDecode === true;
    if (status.state === 'available' || status.state === 'native-denied' || status.state === 'native-unavailable') return status.state;
  } catch { /* Keep the mic closed if permission cannot be verified. */ }
  return 'check-failed';
}

export type NanoInput = 'wake' | 'silent' | 'busy' | 'retry' | 'interrupted' | 'unavailable' | { question: string; captured?: boolean };
export function captureNano(mode: 'wake' | 'question', signal: AbortSignal, milliseconds?: number): Promise<NanoInput> {
  const channel = nativeSpeechChannel();
  if (!channel || !window.isSecureContext) return Promise.resolve('unavailable');
  if (signal.aborted) return Promise.resolve('interrupted');
  const id = crypto.randomUUID();
  return new Promise(resolve => {
    let settled = false;
    const finish = (value: NanoInput) => {
      if (settled) return;
      settled = true;
      clearTimeout(watchdog);
      clearTimeout(cutoff);
      signal.removeEventListener('abort', abort);
      resolve(value);
    };
    const stop = () => { void nativeMessage(channel, 'abort', id).catch(() => {}); };
    const abort = () => { stop(); finish('interrupted'); };
    const questionWindow = mode === 'question' ? (milliseconds ?? 10_000) : null;
    const decoding = questionWindow !== null && localDecode;
    const cutoff = decoding ? setTimeout(() => {
      void nativeMessage(channel, 'stop', id).catch(() => {});
    }, questionWindow!) : undefined;
    const watchdog = setTimeout(() => {
      stop();
      finish(questionWindow === null ? 'unavailable' : 'silent');
    }, (questionWindow ?? 40_000) + (decoding ? 12000 : 0));
    signal.addEventListener('abort', abort, { once: true });
    void nativeMessage(channel, mode === 'wake' ? 'nano-wake' : 'nano-question', id, milliseconds).then(reply => {
      if (mode === 'wake' && reply.wake === true) { finish('wake'); return; }
      if (mode === 'question' && typeof reply.transcript === 'string' && reply.transcript.trim() && reply.transcript.length <= 120) {
        finish({ question: reply.transcript.trim(), ...(decoding && reply.captured === true && { captured: true }) }); return;
      }
      if (reply.error === 'no-speech') finish('silent');
      else if (reply.error === 'audio-capture' || reply.error === 'recognizer-unavailable') finish('retry');
      else if (reply.error === 'aborted' || reply.error === 'interrupted') finish('interrupted');
      else finish('unavailable');
    }, () => finish('unavailable'));
  });
}

async function nativeStatus(channel: NativeChannel, action: 'status' | 'prepare'): Promise<LocalRecognitionStatus> {
  try {
    const { state } = await nativeMessage(channel, action);
    if (state === 'available' || state === 'native-permission' || state === 'native-denied' || state === 'native-unavailable') return state;
  } catch { /* Keep manual input available when iOS does not respond. */ }
  return 'check-failed';
}

export async function requestNativeRecognitionPermission(): Promise<LocalRecognitionStatus> {
  const channel = nativeSpeechChannel();
  return channel && window.isSecureContext ? nativeStatus(channel, 'prepare') : 'blocked';
}

function iosRecognition(channel: NativeChannel): AssistantRecognition {
  let activeId: string | null = null;
  const recognition: AssistantRecognition = {
    processLocally: true, lang: language, continuous: false, interimResults: false, maxAlternatives: 1,
    onresult: null, onerror: null, onend: null,
    start() {
      if (activeId) return;
      const id = crypto.randomUUID();
      activeId = id;
      const finish = (reply: NativeReply) => {
        if (activeId !== id) return;
        activeId = null;
        const text = typeof reply.transcript === 'string' ? reply.transcript.trim() : '';
        if (text && text.length <= 120) recognition.onresult?.({ resultIndex: 0, results: [{ isFinal: true, 0: { transcript: text } }] });
        else recognition.onerror?.({ error: typeof reply.error === 'string' ? reply.error : 'no-speech' });
        recognition.onend?.();
      };
      void nativeMessage(channel, 'start', id).then(finish, () => finish({ error: 'audio-capture' }));
    },
    stop() {
      if (activeId) void nativeMessage(channel, 'stop', activeId).catch(() => {});
    },
    abort() {
      const id = activeId;
      activeId = null;
      if (id) void nativeMessage(channel, 'abort', id).catch(() => {});
    },
  };
  return recognition;
}

function recognitionApi() {
  const browser = window as Window & {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return [browser.SpeechRecognition, browser.webkitSpeechRecognition].find(api => typeof api?.available === 'function');
}

export async function localRecognitionStatus(): Promise<LocalRecognitionStatus> {
  if (!window.isSecureContext) return 'blocked';
  const native = nativeSpeechChannel();
  if (native) return nativeStatus(native, 'status');
  const policy = (document as Document & { featurePolicy?: { allowsFeature(feature: string): boolean } }).featurePolicy;
  if (policy && !policy.allowsFeature('microphone')) return 'blocked';
  const api = recognitionApi();
  if (!api) return 'no-local-api';
  try {
    const status = await api.available?.(localOptions);
    if (status === 'available') return 'available';
    if ((status === 'downloadable' || status === 'downloading') && typeof api.install === 'function') return 'downloadable';
  } catch (error) {
    return error instanceof DOMException && ['NotAllowedError', 'SecurityError'].includes(error.name) ? 'blocked' : 'check-failed';
  }
  return 'unavailable';
}

export async function installLocalRecognition(): Promise<LocalRecognitionStatus> {
  try { await recognitionApi()?.install?.(localOptions); }
  catch { /* Keep the retry available if the package can still be downloaded. */ }
  return localRecognitionStatus();
}

export function createLocalRecognition(): AssistantRecognition | null {
  if (!window.isSecureContext) return null;
  const native = nativeSpeechChannel();
  if (native) return iosRecognition(native);
  const Api = recognitionApi();
  if (!Api) return null;
  const recognition = new Api();
  if (!('processLocally' in recognition)) return null;
  recognition.processLocally = true;
  if (recognition.processLocally !== true) return null;
  recognition.lang = language;
  recognition.continuous = false;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  return recognition;
}

export async function microphonePermission(request = false): Promise<string> {
  const channel = nativeSpeechChannel();
  if (channel) {
    try {
      const { state } = await nativeMessage(channel, request ? 'mic-request' : 'mic-status');
      if (state === 'granted' || state === 'denied' || state === 'prompt') return state;
    } catch { /* Older shells expose microphone access through WebKit only. */ }
  }
  if (!request) {
    try { return (await navigator.permissions.query({ name: 'microphone' as PermissionName })).state; }
    catch { return 'unknown'; }
  }
  try {
    const stream = await navigator.mediaDevices.getUserMedia({audio: true, video: false});
    stream.getTracks().forEach(track => track.stop());
    return 'granted';
  } catch (error) {
    return error instanceof DOMException && error.name === 'NotAllowedError' ? 'denied' : 'unavailable';
  }
}
