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

type NativeAction = 'status' | 'prepare' | 'start' | 'stop' | 'abort';
type NativeReply = { state?: unknown; transcript?: unknown; error?: unknown };
interface NativeChannel {
  postMessage(request: { action: NativeAction; id?: string }): Promise<unknown>;
}

function nativeSpeechChannel() {
  const browser = window as Window & { webkit?: { messageHandlers?: { novaWayAssistantSpeech?: NativeChannel } } };
  const channel = browser.webkit?.messageHandlers?.novaWayAssistantSpeech;
  return typeof channel?.postMessage === 'function' ? channel : undefined;
}

async function nativeMessage(channel: NativeChannel, action: NativeAction, id?: string): Promise<NativeReply> {
  const reply = await channel.postMessage(id ? { action, id } : { action });
  return reply && typeof reply === 'object' ? reply : {};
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
