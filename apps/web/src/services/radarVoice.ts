import { radarQaAllowed, type JourneyRadarSource, type RadarQaRuntime } from '@/components/journey/JourneyRadarHud';
import { JourneyVoiceArbiter, type VoiceArbiterEvent, type VoiceDiscardReason } from './journeyVoice';
import type { AlertCandidate, CandidateAcknowledgement } from './radarEncounter';

export type RadarDeliveryPhase = 'ELIGIBLE' | 'ACCEPTED' | 'PENDING' | 'STARTED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED' | 'REJECTED';
export interface RadarVoiceEvent {
  channel: 'radar' | 'arbiter' | 'welcome'; phase: string; reason?: string; key?: string; kind?: string;
  candidateId?: string; runId?: string; tripId?: string; episodeId?: string | null; wallMs: number; simulationMs?: number;
}
export type RadarAckDispatcher = (runId: string, ack: CandidateAcknowledgement) => void;
export interface RadarVoiceBridge {
  enabled: boolean;
  acknowledge: RadarAckDispatcher;
  record: (event: RadarVoiceEvent) => void;
  registerWelcomeHold?: (hold: (() => (() => void)) | null) => void;
}
export interface RadarVoiceFrame {
  source: JourneyRadarSource | null; runtime: RadarQaRuntime; tripId: string | undefined;
  safetyEnabled: boolean; visible: boolean;
}
export interface RadarVoiceClock { now: () => number; set: (work: () => void, ms: number) => unknown; clear: (handle: unknown) => void }
const wallClock: RadarVoiceClock = { now: Date.now, set: (work, ms) => setTimeout(work, ms), clear: h => clearTimeout(h as ReturnType<typeof setTimeout>) };
interface Dispatch {
  key: string; candidate: AlertCandidate; tripId: string; activationId: number; runId: string; bridge: RadarVoiceBridge;
  phase: RadarDeliveryPhase; started: boolean; candidateDeadline: number; timer: unknown;
}
const terminal = (p: RadarDeliveryPhase) => ['COMPLETED', 'CANCELLED', 'EXPIRED', 'REJECTED'].includes(p);
const coreTerminal = (c: AlertCandidate) => ['DELIVERED', 'CANCELLED', 'EXPIRED'].includes(c.status);
/** Transport bookkeeping only. Geometry, encounters, episodes and eligibility remain owned by the three Cores. */
export class RadarVoiceAdapter {
  private frame: RadarVoiceFrame | null = null;
  private dispatches = new Map<string, Dispatch>();
  private session = '';
  private binding: { activationId: number; tripId: string } | null = null;
  private closed = false;
  private readonly arbiter: JourneyVoiceArbiter;
  private readonly clock: RadarVoiceClock;
  private readonly read?: () => RadarVoiceFrame;
  constructor(arbiter: JourneyVoiceArbiter, clock: RadarVoiceClock = wallClock, read?: () => RadarVoiceFrame) { this.arbiter = arbiter; this.clock = clock; this.read = read; }
  private refresh() { if (this.read && !this.closed) this.frame = this.read(); }
  private authorized(f = this.frame): boolean {
    return !!f && !!f.runtime && radarQaAllowed(f.runtime) && !!f.tripId && !!f.source?.enabled && !!f.source.voice?.enabled &&
      (!this.binding || this.binding.activationId === f.source.activationId && this.binding.tripId === f.tripId);
  }
  private snapshotValid(): boolean {
    const s = this.frame?.source, p = s?.snapshot, c = s?.cursor;
    return !!p && !!c && Number.isFinite(p.nowMs) && Number.isFinite(p.revision) &&
      Array.isArray(p.encounterState?.encounters) && Array.isArray(p.encounter?.alertCandidates) && Array.isArray(p.encounter?.activeAlerts) &&
      Number.isFinite(s?.receivedAtMs) && s!.receivedAtMs! <= this.clock.now() &&
      c.runId === p.encounterState.runId && c.nowMs === p.nowMs && c.revision === p.revision &&
      p.radar?.evaluatedAtMs === p.nowMs && p.collision?.evaluatedAtMs === p.nowMs && p.encounterState.lastNowMs === p.nowMs &&
      p.encounter.nextState?.runId === c.runId && p.radar.status === 'AVAILABLE' && p.collision.status === 'AVAILABLE' && p.encounter.status === 'AVAILABLE';
  }
  private current(d: Dispatch): AlertCandidate | undefined {
    this.refresh();
    const f = this.frame, s = f?.source;
    if (this.closed || !this.authorized() || !this.snapshotValid() || f?.tripId !== d.tripId || s?.activationId !== d.activationId || s.cursor?.runId !== d.runId) return;
    const e = s.snapshot?.encounterState.encounters.find(e => e.id === d.candidate.encounterId);
    return d.candidate.kind === 'EMERGENCY' ? e?.episode?.id === d.candidate.episodeId ? e.episode.candidate : undefined : e?.normalCandidate ?? undefined;
  }
  private evidence(c: AlertCandidate): number | null {
    const f = this.frame, source = f?.source, s = source?.snapshot;
    if (!this.authorized() || !f?.safetyEnabled || !f.visible || !this.snapshotValid() || !s || !source || coreTerminal(c) ||
      typeof c.id !== 'string' || !Number.isFinite(c.expiresAtMs) || c.expiresAtMs <= s.nowMs) return null;
    const e = s.encounterState.encounters.find(e => e.id === c.encounterId);
    if (!e || e.quality !== 'CONFIRMED' || e.lifecycle !== 'TRACKING') return null;
    const level = c.kind === 'EMERGENCY' ? 'EMERGENCY' : 'VOICE';
    if (c.kind === 'EMERGENCY' && (!e.episode || e.episode.id !== c.episodeId || e.episode.phase !== 'ACTIVE' || e.episode.evidence !== 'confirmed')) return null;
    if (c.kind === 'HAZARD' && e.normalCandidate?.id !== c.id) return null;
    const a = s.encounter.activeAlerts.find(a => a.encounterId === e.id && a.level === level && a.confirmation === 'confirmed' && a.observedAtMs === s.nowMs && a.validUntilMs > s.nowMs);
    if (!a) return null;
    return source.receivedAtMs! + Math.min(c.expiresAtMs - s.nowMs, a.validUntilMs - s.nowMs);
  }
  private valid(d: Dispatch): boolean {
    const c = this.current(d), until = c ? this.evidence(c) : null;
    return !terminal(d.phase) && until !== null && this.clock.now() < Math.min(until, d.candidateDeadline);
  }
  private log(d: Dispatch, phase: RadarDeliveryPhase, reason?: string) {
    d.phase = phase;
    d.bridge.record({ channel: 'radar', phase, reason, key: d.key, kind: d.candidate.kind,
      candidateId: d.candidate.id, episodeId: d.candidate.episodeId, tripId: d.tripId, runId: d.runId,
      wallMs: this.clock.now(), simulationMs: this.frame?.source?.snapshot?.nowMs });
  }
  private acknowledge(d: Dispatch, disposition: CandidateAcknowledgement['disposition']) {
    const c = this.current(d);
    if (c && !coreTerminal(c)) d.bridge.acknowledge(d.runId, { eventId: c.id, disposition });
  }
  private finish(d: Dispatch, phase: 'CANCELLED' | 'EXPIRED' | 'REJECTED', reason: string) {
    if (terminal(d.phase)) return;
    this.clock.clear(d.timer); this.log(d, phase, reason);
    this.arbiter.cancelKey(d.key, phase === 'EXPIRED' ? 'EXPIRED' : 'CANCELLED');
    // The Core exposes a cancelled ACK, not a wall-clock expired ACK. Its own simulation expiry remains unchanged.
    this.acknowledge(d, 'cancelled');
  }
  private arm(d: Dispatch) {
    this.clock.clear(d.timer);
    const c = this.current(d), until = c ? this.evidence(c) : null;
    if (until === null || this.clock.now() >= Math.min(until, d.candidateDeadline)) { this.finish(d, 'EXPIRED', 'VALIDITY_ENDED'); return; }
    d.timer = this.clock.set(() => {
      if (terminal(d.phase)) return;
      if (this.valid(d)) this.arm(d); else this.finish(d, 'EXPIRED', 'WALL_DEADLINE');
    }, Math.min(until, d.candidateDeadline) - this.clock.now());
  }
  update(frame: RadarVoiceFrame) {
    if (this.closed) return;
    const session = JSON.stringify([frame.tripId, frame.source?.activationId, frame.source?.cursor?.runId]);
    this.frame = frame;
    if (!frame.source?.enabled) this.binding = null;
    else if (frame.tripId && (!this.binding || this.binding.activationId !== frame.source.activationId)) this.binding = { activationId: frame.source.activationId, tripId: frame.tripId };
    if (this.session !== session) {
      for (const d of this.dispatches.values()) this.finish(d, 'CANCELLED', 'SESSION_CHANGED');
      this.dispatches.clear(); this.session = session;
    }
    const s = frame.source?.snapshot;
    const ids = new Set(s?.encounterState?.encounters?.flatMap(e => [e.normalCandidate?.id, e.episode?.candidate.id].filter(Boolean)) ?? []);
    for (const [key, d] of this.dispatches) {
      if (!terminal(d.phase)) {
        if (!this.authorized() || !frame.safetyEnabled || !frame.visible) this.finish(d, 'CANCELLED', 'SOURCE_MUTE_OR_VISIBILITY');
        else if (!this.valid(d)) this.finish(d, this.clock.now() >= d.candidateDeadline || (this.current(d)?.expiresAtMs ?? Infinity) <= (s?.nowMs ?? 0) ? 'EXPIRED' : 'CANCELLED', 'EVIDENCE_OR_DEADLINE_ENDED');
        else this.arm(d);
      }
      if (terminal(d.phase) && !ids.has(d.candidate.id)) this.dispatches.delete(key);
    }
    if (!this.authorized() || !frame.safetyEnabled || !frame.visible || !this.snapshotValid() || !s) return;
    for (const kind of ['EMERGENCY', 'HAZARD'] as const) {
      if ([...this.dispatches.values()].some(d => d.candidate.kind === kind && !terminal(d.phase))) continue;
      for (const candidate of s.encounter.alertCandidates.filter(c => c.kind === kind)) {
        const key = JSON.stringify([frame.tripId, frame.source!.activationId, s.encounterState.runId, candidate.encounterId, candidate.episodeId, candidate.id]);
        if (this.dispatches.has(key)) continue;
        const deadline = this.evidence(candidate);
        if (deadline === null || deadline <= this.clock.now()) continue;
        const d: Dispatch = { key, candidate, tripId: frame.tripId!, activationId: frame.source!.activationId,
          runId: s.encounterState.runId, bridge: frame.source!.voice!, phase: 'ELIGIBLE', started: false,
          candidateDeadline: frame.source!.receivedAtMs! + candidate.expiresAtMs - s.nowMs, timer: null };
        this.dispatches.set(key, d); this.log(d, 'ELIGIBLE');
        const accepted = this.arbiter.submit({ key, kind: kind === 'EMERGENCY' ? 'radar-emergency' : 'radar-hazard',
          text: kind === 'EMERGENCY' ? 'Mô phỏng. Cảnh báo nguy cơ va chạm phía trước.' : 'Mô phỏng. Phía trước có cảnh báo an toàn, hãy chú ý.',
          expires: d.candidateDeadline, valid: () => this.valid(d), guardLifecycle: true,
          onStart: () => { if (d.started || terminal(d.phase)) return; if (!this.valid(d)) { this.finish(d, 'EXPIRED', 'INVALID_BEFORE_START'); return; } d.started = true; this.log(d, 'STARTED'); },
          onComplete: () => {
            if (terminal(d.phase)) return;
            if (!d.started) { this.finish(d, 'REJECTED', 'COMPLETION_WITHOUT_START'); return; }
            if (!this.valid(d)) { this.finish(d, 'EXPIRED', 'INVALID_BEFORE_COMPLETION'); return; }
            this.clock.clear(d.timer); this.log(d, 'COMPLETED'); this.acknowledge(d, 'delivered');
          },
          onError: () => this.finish(d, 'REJECTED', 'SPEECH_ERROR'),
          onDiscard: (reason: VoiceDiscardReason) => this.finish(d, reason === 'EXPIRED' ? 'EXPIRED' : 'CANCELLED', reason),
        });
        if (!accepted) this.finish(d, 'REJECTED', 'ARBITER_REJECTED');
        else { this.log(d, 'ACCEPTED'); this.log(d, 'PENDING'); this.arm(d); }
        break;
      }
    }
  }
  observe(event: VoiceArbiterEvent) {
    this.refresh();
    if (this.authorized()) this.frame!.source!.voice!.record({ ...event, channel: 'arbiter', wallMs: this.clock.now(), simulationMs: this.frame?.source?.snapshot?.nowMs });
  }
  holdWelcome(): (() => void) | null { this.refresh(); return this.authorized() ? this.arbiter.holdExternalAudio() : null; }
  close() { if (this.closed) return; this.closed = true; for (const d of this.dispatches.values()) this.finish(d, 'CANCELLED', 'CLOSED'); this.dispatches.clear(); }
}
