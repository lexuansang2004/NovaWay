import { API_BASE_URL } from '@/lib/endpoints';
import { NANO_GREETING, NANO_FAREWELL, NANO_TIP } from './nanoConversation';

const lines = new Map([
  [NANO_GREETING, 'hello'], [NANO_FAREWELL, 'bye'], [NANO_TIP, 'tip'],
  ['Rất vui được đồng hành cùng bạn.', 'thanks'],
  ['Nano đây, mình đang đồng hành cùng bạn. Bạn muốn hỏi gì?', 'greet'],
  ['Bạn có thể hỏi về xe, tốc độ, hướng rẽ, quãng đường hoặc thời gian đến.', 'help'],
]);

function numberParts(value: string) {
  const [integer, decimal] = value.split(/[.,]/);
  const n = Number(integer), rest = n % 100, unit = n % 10;
  const ids: string[] = [];
  if (n >= 100) {
    ids.push(String(Math.floor(n / 100)), 'hundred');
    if (rest > 0 && rest < 10) ids.push('le');
  }
  if (rest >= 20 && unit) {
    ids.push(String(rest - unit), unit === 1 ? 'mot' : unit === 5 ? 'lam' : String(unit));
  } else if (rest || !n) ids.push(String(rest));
  if (decimal && decimal !== '0') ids.push('point', decimal);
  return ids;
}

// Only render complete, recognized answers. Never approximate a measurement.
export function voiceParts(text: string): string[] {
  const line = lines.get(text);
  if (line) return [line];
  const speed = /^(Tốc độ hiện tại|Tốc độ ước tính|Giới hạn theo dữ liệu tuyến là) (\d{1,3}(?:,\d)?) km\/h\.$/.exec(text);
  if (speed) return [speed[1] === 'Tốc độ hiện tại' ? 'speed' : speed[1] === 'Tốc độ ước tính' ? 'estimated' : 'limit',
    ...numberParts(speed[2]), 'kmh'];
  const distance = /^Còn khoảng (\d{1,3}(?:\.\d)?) (km|m) đến điểm đến\.$/.exec(text);
  if (distance) return ['left', ...numberParts(distance[1]), distance[2] === 'km' ? 'km' : 'meters'];
  const eta = /^Còn khoảng (\d{1,3}) phút theo tuyến hiện tại\.$/.exec(text);
  return eta ? ['left', ...numberParts(eta[1]), 'minutes'] : [];
}

type Pack = { clips: Record<string,string> };
async function loadPack(signal: AbortSignal): Promise<Pack> {
  const url = API_BASE_URL + '/nano/voice-v13';
  const cache = await globalThis.caches?.open('novaway-nano-v13').catch(() => undefined);
  const cached = await cache?.match(url).catch(() => undefined);
  const response = cached ?? await fetch(url, { signal, credentials: 'omit' });
  if (!response.ok) throw Error('Audio unavailable');
  const data = await response.json();
  if (!data?.clips?.hello) throw Error('Invalid audio');
  if (!cached && cache) void cache.put(url, new Response(JSON.stringify(data))).catch(() => {});
  return data;
}

export class NanoVoice {
  private context?: AudioContext;
  private pack?: Promise<Pack | undefined>;
  private readonly lifetime = new AbortController();
  private readonly buffers = new Map<string,Promise<AudioBuffer>>();

  // Called synchronously from a user gesture so WebKit can unlock playback.
  enable() {
    if (this.lifetime.signal.aborted || typeof AudioContext === 'undefined') return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state !== 'running') void this.context.resume().catch(() => {});
      this.pack ??= loadPack(this.lifetime.signal).catch(() => {
        this.pack = undefined;
        return undefined;
      });
    } catch { /* The device voice remains available. */ }
  }

  private decode(ctx: AudioContext, key: string, data: string) {
    let buffer = this.buffers.get(key);
    if (!buffer) {
      buffer = ctx.decodeAudioData(Uint8Array.from(atob(data), c => c.charCodeAt(0)).buffer);
      this.buffers.set(key, buffer);
    }
    return buffer;
  }

  async play(text: string, signal: AbortSignal, onStart?: () => void): Promise<boolean> {
    const ctx = this.context, ids = voiceParts(text);
    if (!ctx || !this.pack || !ids.length || signal.aborted) return false;
    const prepare = async () => {
      if (ctx.state !== 'running') await ctx.resume();
      const pack = await this.pack;
      if (!pack || signal.aborted || ids.some(id => !pack.clips[id])) return;
      return Promise.all(ids.map(id => this.decode(ctx, id, pack.clips[id])));
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const buffers = await Promise.race([
      prepare().catch(() => undefined),
      new Promise<undefined>(resolve => { timer = setTimeout(() => resolve(undefined), text === NANO_TIP ? 100 : 550); }),
    ]).finally(() => clearTimeout(timer));
    if (!buffers || signal.aborted || ctx.state !== 'running' || this.lifetime.signal.aborted) return false;
    return new Promise<boolean>((resolve, reject) => {
      const nodes: AudioBufferSourceNode[] = [];
      let watchdog: ReturnType<typeof setTimeout>;
      const finish = (interrupted: boolean) => {
        clearTimeout(watchdog);
        signal.removeEventListener('abort', abort);
        for (const node of nodes) {
          node.onended = null;
          if (interrupted) try { node.stop(); } catch { /* unscheduled */ }
          node.disconnect();
        }
        if (interrupted) reject(Error('Nano interrupted'));
        else resolve(true);
      };
      const abort = () => finish(true);
      signal.addEventListener('abort', abort, { once: true });
      let offset = ctx.currentTime + 0.015;
      try {
        for (const buffer of buffers) {
          const node = ctx.createBufferSource();
          nodes.push(node);
          node.buffer = buffer;
          node.connect(ctx.destination);
          node.start(offset);
          offset += buffer.duration;
        }
        nodes[nodes.length - 1].onended = () => finish(false);
        watchdog = setTimeout(abort, (offset - ctx.currentTime) * 1000 + 1000);
        onStart?.();
      } catch { abort(); }
    });
  }

  close() {
    this.lifetime.abort();
    void this.context?.close().catch(() => {});
    this.buffers.clear();
  }
}
