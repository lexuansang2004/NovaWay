import type { NavRoute } from './journeyNavigation';
import { navigationMeasure } from './navigationProgress';
export type VoiceKind = 'navigation' | 'terrain' | 'sign-urgent' | 'sign' | 'test' | 'radar-hazard' | 'radar-emergency' | 'assistant' | 'assistant-summary' | 'camera' | 'camera-tone' | 'nano';
export type VoiceDiscardReason = 'CANCELLED' | 'CLOSED' | 'REPLACED' | 'PREEMPTED' | 'EXPIRED' | 'INVALID' | 'EXTERNAL_AUDIO';
export interface VoiceArbiterEvent { key: string; kind: VoiceKind; phase: 'ACCEPTED' | 'STARTED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REJECTED' | 'ERROR'; reason?: string }
export interface VoiceJob { key: string; kind: VoiceKind; text: string; expires: number; valid: () => boolean; onStart?:()=>void; onComplete?:()=>void; onError?:()=>void; onDiscard?:(reason:VoiceDiscardReason)=>void; guardLifecycle?:boolean }
export interface SpeechPort { available(kind?: VoiceKind): boolean; play(text: string, kind: VoiceKind, signal: AbortSignal, onStart?:()=>void): Promise<void> }
const voiceOrder:VoiceKind[]=['radar-emergency','terrain','sign-urgent','sign','radar-hazard','navigation','camera-tone','camera','test','assistant','assistant-summary','nano'];
/** One audio lane; warnings preempt directions, only the latest valid direction resumes. */
export class JourneyVoiceArbiter {
  private active: { job: VoiceJob; controller: AbortController } | null = null;
  private pending = new Map<VoiceKind, VoiceJob>();
  private holds = new Set<symbol>();
  private voiceInput: (() => void) | null = null;
  private closed = false;
  private failed = false;
  private readonly port: SpeechPort;
  private readonly report: (status: 'speaking' | 'ready' | 'unavailable' | 'error') => void;
  private readonly now: () => number;
  private readonly observe?: (event: VoiceArbiterEvent) => void;
  constructor(port: SpeechPort, report: (status: 'speaking' | 'ready' | 'unavailable' | 'error') => void = () => {},
    now: () => number = Date.now, observe?: (event: VoiceArbiterEvent) => void) {
    this.port = port; this.report = report; this.now = now; this.observe = observe;
  }
  private event(job: VoiceJob, phase: VoiceArbiterEvent['phase'], reason?: string) {
    try { this.observe?.({ key: job.key, kind: job.kind, phase, reason }); } catch { /* Diagnostics cannot own the audio lane. */ }
  }
  private discard(job: VoiceJob, reason: VoiceDiscardReason) {
    this.event(job, reason === 'EXPIRED' ? 'EXPIRED' : reason === 'INVALID' ? 'REJECTED' : 'CANCELLED', reason);
    job.onDiscard?.(reason);
  }
  submit(job: VoiceJob) {
    if (this.closed || !job.valid() || job.expires <= this.now()) return false;
    if (!this.port.available(job.kind)) { this.report('unavailable'); return false; }
    this.failed = false;
    if (this.active?.job.key === job.key || this.pending.get(job.kind)?.key === job.key) return true;
    const replaced = this.pending.get(job.kind);
    if (replaced) this.discard(replaced, 'REPLACED');
    this.pending.set(job.kind, job); this.event(job, 'ACCEPTED');
    if (this.active && voiceOrder.indexOf(job.kind) < voiceOrder.indexOf(this.active.job.kind)) {
      const previous = this.active; this.active = null;
      if (previous.job.kind === 'navigation' && !this.pending.has('navigation')) { this.pending.set('navigation', previous.job); this.event(previous.job, 'CANCELLED', 'PREEMPTED_REQUEUED'); }
      else this.discard(previous.job, 'PREEMPTED');
      previous.controller.abort();
    }
    this.pump(); return true;
  }
  cancel(kind: VoiceKind) {
    const pending = this.pending.get(kind); this.pending.delete(kind);
    if (pending) this.discard(pending, 'CANCELLED');
    if (this.active?.job.kind === kind) { const old = this.active; this.active = null; this.discard(old.job, 'CANCELLED'); old.controller.abort(); }
    this.pump();
  }
  /** Identity fencing prevents a late callback cancelling a newer job of the same kind. */
  cancelKey(key: string, reason: VoiceDiscardReason = 'CANCELLED') {
    for (const [kind, job] of this.pending) if (job.key === key) { this.pending.delete(kind); this.discard(job, reason); }
    if (this.active?.job.key === key) { const old = this.active; this.active = null; this.discard(old.job, reason); old.controller.abort(); }
    this.pump();
  }
  listenUntilSpeech(interrupt: () => void): (() => void) | null {
    if (this.closed || this.active || this.pending.size || this.holds.size || this.voiceInput) return null;
    this.voiceInput = interrupt;
    return () => { if (this.voiceInput === interrupt) this.voiceInput = null; };
  }
  interruptVoiceInput() {
    const interrupt = this.voiceInput;
    this.voiceInput = null;
    try { interrupt?.(); } catch { /* Voice input cannot interrupt a safety cue. */ }
  }
  /** Existing welcome audio can reserve this lane; leases cannot release each other. */
  holdExternalAudio(): () => void {
    if (this.closed) return () => {};
    this.interruptVoiceInput();
    const lease = Symbol('welcome'); this.holds.add(lease);
    const old = this.active;
    if (old) {
      this.active = null;
      if (old.job.kind === 'navigation' && !this.pending.has('navigation')) { this.pending.set('navigation', old.job); this.event(old.job, 'CANCELLED', 'EXTERNAL_AUDIO_REQUEUED'); }
      else this.discard(old.job, 'EXTERNAL_AUDIO');
      old.controller.abort();
    }
    return () => { if (this.holds.delete(lease)) this.pump(); };
  }
  refreshNavigation(job: VoiceJob) { if (this.pending.has('navigation') && !this.closed) this.pending.set('navigation', job); }
  private pump() {
    if (this.closed || this.active || this.holds.size) return;
    let job: VoiceJob | undefined;
    for (const kind of voiceOrder) {
      const candidate = this.pending.get(kind); this.pending.delete(kind);
      if (candidate && candidate.expires > this.now() && candidate.valid()) { job = candidate; break; }
      if (candidate) this.discard(candidate, candidate.expires <= this.now() ? 'EXPIRED' : 'INVALID');
    }
    if (!job) { if (!this.failed) this.report('ready'); return; }
    const own = { job, controller: new AbortController() }; this.active = own;
    this.interruptVoiceInput();
    this.report('speaking');
    const guarded = () => !own.job.guardLifecycle || (own.job.expires > this.now() && own.job.valid());
    const reject = () => this.cancelKey(own.job.key, own.job.expires <= this.now() ? 'EXPIRED' : 'INVALID');
    void Promise.resolve().then(() => {
      if (this.closed || own.controller.signal.aborted) return;
      if (!guarded()) { reject(); return; }
      return this.port.play(own.job.text, own.job.kind, own.controller.signal, () => {
        if (this.closed || own.controller.signal.aborted) return;
        if (!guarded()) { reject(); return; }
        this.event(own.job, 'STARTED'); own.job.onStart?.();
      });
    }).then(() => {
      if (own.controller.signal.aborted || this.closed) return;
      if (!guarded()) { reject(); return; }
      this.event(own.job, 'COMPLETED'); own.job.onComplete?.();
    }).catch(() => {
      if (!own.controller.signal.aborted && !this.closed) {
        this.failed = true; this.report('error'); this.event(own.job, 'ERROR'); own.job.onError?.();
      }
    }).finally(() => { if (this.active === own) { this.active = null; this.pump(); } });
  }
  close() {
    this.closed = true;
    this.interruptVoiceInput();
    for (const job of this.pending.values()) this.discard(job, 'CLOSED');
    this.pending.clear(); this.holds.clear();
    const old = this.active; this.active = null;
    if (old) { this.discard(old.job, 'CLOSED'); old.controller.abort(); }
  }
}
export function localVietnameseVoice(synth: SpeechSynthesis) { return synth.getVoices().find(v => v.localService === true && /^vi(?:-|$)/i.test(v.lang)); }
/** Speech-only pronunciation hint; UI labels and stored instructions retain the brand spelling. */
export function spokenVietnameseText(text: string) { return text.replace(/(?<![\p{L}\p{N}_])NovaWay(?![\p{L}\p{N}_])/giu, 'Nô va Uây'); }
export function localSpeechPort(synth: SpeechSynthesis, create: (text: string) => SpeechSynthesisUtterance = text => new SpeechSynthesisUtterance(text)): SpeechPort {
  return {
    available: () => !!localVietnameseVoice(synth),
    play: (text, kind, signal, onStart) => new Promise<void>((resolve, reject) => {
      const voice = localVietnameseVoice(synth); if (!voice || signal.aborted) { reject(Error('Local voice unavailable')); return; }
      const utterance = create(spokenVietnameseText(text).slice(0, 600)); utterance.voice = voice; utterance.lang = voice.lang;
      utterance.rate = kind === 'terrain' ? 1.05 : 0.95; utterance.pitch = kind === 'terrain' ? 1.08 : 1;
      if (kind === 'nano' || kind === 'assistant') { utterance.rate = 1; utterance.pitch = 1.09; }
      let done = false;
      const finish = (error = false) => { if (done) return; done = true; clearTimeout(timer); signal.removeEventListener('abort', abort); utterance.onstart=null;utterance.onend = null; utterance.onerror = null; if (error) reject(Error('Speech interrupted')); else resolve(); };
      const abort = () => { synth.cancel(); finish(true); };
      const timer = setTimeout(() => { synth.cancel(); finish(true); }, 20000);
      let started=false;utterance.onstart=()=>{if(!done&&!started&&!signal.aborted){started=true;onStart?.();}};
      utterance.onend = () => finish(); utterance.onerror = () => finish(true); signal.addEventListener('abort', abort, { once: true });
      try { synth.resume(); synth.speak(utterance); } catch { finish(true); }
    }),
  };
}
export interface NavigationVoiceCue { key: string; text: string }
export function spokenNavigationDistance(distance: number) {
  return distance >= 1000 ? (distance / 1000).toFixed(1).replace('.', ' phẩy ') + ' ki lô mét' : Math.max(10, Math.round(distance / 10) * 10) + ' mét';
}
export function navigationVoiceCue(route: NavRoute, meters: number, arrived: boolean): NavigationVoiceCue | null {
  if (arrived) return { key: route.id + ':arrived', text: 'Bạn đã đến gần điểm đến. Hãy dừng xe ở nơi an toàn.' };
  const measure = navigationMeasure(route.polyline), index = route.steps.findIndex(s => measure[s.offset] > meters + 8);
  const i = index < 0 ? route.steps.length - 1 : index, step = route.steps[i], distance = Math.max(0, measure[step.offset] - meters);
  if (distance > 150 || step.action.toLowerCase() === 'continue') return null;
  const stage = distance <= 25 ? 'near' : 'prepare';
  const instruction = step.instruction
    .split(/[.!?](?:\s|$)|;\s*|,\s*đi thêm\s/iu, 1)[0]
    .replace(/(?<!\p{L})đường\s+đường(?!\p{L})/giu, 'đường')
    .trim();
  return instruction ? {
    key: [route.id, i, stage].join(':'),
    text: 'Trong khoảng ' + spokenNavigationDistance(distance) + ', ' + instruction + '.',
  } : null;
}
const preferences = new Map<string, boolean>();
export const voicePreferenceKey = (user: string) => 'novaway.journey-voice.v1:' + user;
export function readVoicePreference(user: string): boolean {
  if (preferences.has(user)) return preferences.get(user)!;
  try { const v = JSON.parse(localStorage.getItem(voicePreferenceKey(user)) ?? 'null'); return v?.version === 1 && v.enabled === true; } catch { return false; }
}
export function saveVoicePreference(user: string, enabled: boolean): boolean {
  try { localStorage.setItem(voicePreferenceKey(user), JSON.stringify({ version: 1, enabled })); preferences.delete(user); return true; } catch { preferences.set(user, enabled); return false; }
}
export interface TerrainVoiceEvent { tripId: string; id: string; kind: 'pothole' | 'steep_slope' | 'rough_surface'; expires: number }
export interface TerrainVoiceSource { subscribe(listener: (event: TerrainVoiceEvent) => void): () => void }
/** Adapter boundary. Sensor/terrain producers may publish verified events; no fake GPS-derived hazards. */
export function createTerrainVoiceSource() {
  const listeners = new Set<(event: TerrainVoiceEvent) => void>();
  return { subscribe: (fn: (event: TerrainVoiceEvent) => void) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, publish: (event: TerrainVoiceEvent) => { for (const fn of listeners) fn(event); } };
}
export const journeyTerrainVoiceSource = createTerrainVoiceSource();
export const terrainVoiceText = { pothole: 'Cảnh báo địa hình. Phía trước có ổ gà. Hãy giảm tốc độ.', steep_slope: 'Cảnh báo địa hình. Phía trước có dốc lớn. Hãy chú ý.', rough_surface: 'Cảnh báo địa hình. Mặt đường phía trước gồ ghề. Hãy giảm tốc độ.' };
