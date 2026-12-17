import { Profiler, createContext, useContext, useEffect, useRef } from 'react';
import type { RadarVoiceBridge } from '@/services/radarVoice';
import type { Simulation } from '@/qa/radarSimulator';

export type JourneyRadarSnapshot = Pick<Simulation, 'serial' | 'nowMs' | 'revision' | 'ego' | 'radar' | 'collision' | 'encounter' | 'encounterState'>;
export interface JourneyRadarSource {
  enabled: boolean;
  receivedAtMs?: number;
  voice?: RadarVoiceBridge;
  activationId: number;
  snapshot: JourneyRadarSnapshot | null;
  cursor: { runId: string; nowMs: number; revision: number } | null;
  disable: () => void;
}
export const JourneyRadarSourceContext = createContext<JourneyRadarSource | null>(null);
export interface RadarQaRuntime { protocol: string; hostname: string; pathname: string; api: unknown; key: unknown; navigation: unknown }
export function radarQaAllowed(r: RadarQaRuntime): boolean {
  return r.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(r.hostname) && r.pathname === '/journey-safety.html' &&
    r.api === 'http://127.0.0.1:5319/api' && r.key === 'fixture-here-key-not-for-live-use' && r.navigation === 'true';
}
export interface JourneyRadarView {
  status: 'AVAILABLE' | 'DEGRADED' | 'UNAVAILABLE'; reason: string; nowMs: number | null;
  speedKmh: number | null; headingDeg: number | null; fov: number | null; rangeM: number | null;
  visualM: number | null; voiceM: number | null; detected: number | null;
  level: 'SAFE' | 'VISUAL' | 'VOICE ELIGIBLE' | 'EMERGENCY' | 'DEGRADED' | 'UNAVAILABLE';
  entityId: string | null; entityType: string | null; distanceM: number | null; ttcS: number | null;
  quality: string; episode: string; candidate: string;
  voiceConnected?: boolean;
}
const unavailable = (reason: string): JourneyRadarView => ({ status: 'UNAVAILABLE', reason, nowMs: null,
  speedKmh: null, headingDeg: null, fov: null, rangeM: null, visualM: null, voiceM: null, detected: null,
  level: 'UNAVAILABLE', entityId: null, entityType: null, distanceM: null, ttcS: null, quality: 'UNKNOWN', episode: 'Không có', candidate: 'Không có' });
/** Presentation projection only: thresholds, risk and eligibility are never recomputed here. */
export function journeyRadarView(source: JourneyRadarSource | null): JourneyRadarView {
  if (!source?.enabled) return unavailable('RADAR_SOURCE_UNAVAILABLE');
  const s = source.snapshot, cursor = source.cursor;
  if (!s || !cursor) return unavailable('RADAR_SNAPSHOT_UNAVAILABLE');
  if (!Number.isFinite(s.nowMs) || cursor.nowMs !== s.nowMs || cursor.revision !== s.revision || cursor.runId !== s.encounterState.runId ||
    s.radar.evaluatedAtMs !== s.nowMs || s.collision.evaluatedAtMs !== s.nowMs || s.encounterState.lastNowMs !== s.nowMs || s.encounter.nextState?.runId !== cursor.runId)
    return unavailable('STALE_OR_MIXED_SNAPSHOT');
  const c = s.radar.configuration;
  const ready = s.radar.status === 'AVAILABLE' && s.collision.status === 'AVAILABLE' && s.encounter.status === 'AVAILABLE';
  const current = s.encounter.activeAlerts.filter(a => a.observedAtMs === s.nowMs && a.validUntilMs >= s.nowMs);
  const a = current.find(a => a.level === 'EMERGENCY' && a.confirmation === 'confirmed') ?? current[0];
  const en = a ? s.encounterState.encounters.find(e => e.id === a.encounterId) : undefined;
  const raw = a ? s.radar.entities.find(e => e.entityId === a.entityId) : undefined;
  const track = a ? s.collision.tracks.find(t => t.entityId === a.entityId) : undefined;
  const confirmed = !!a && !!raw && en?.quality === 'CONFIRMED' && a.confirmation === 'confirmed';
  const level = !a ? ready ? 'SAFE' : 'DEGRADED' : !confirmed ? 'DEGRADED' : a.level === 'VOICE' ? 'VOICE ELIGIBLE' : a.level;
  return { status: ready ? 'AVAILABLE' : 'DEGRADED', reason: ready ? 'SYNTHETIC_SNAPSHOT' : 'QUALITY_INSUFFICIENT', nowMs: s.nowMs,
    speedKmh: c?.effectiveSpeedKmh ?? null, headingDeg: s.radar.inputValidation.valid ? s.ego.headingDeg : null,
    fov: c?.totalFovDeg ?? null, rangeM: c?.detectionRangeM ?? null, visualM: c?.visualThresholdM ?? null, voiceM: c?.voiceThresholdM ?? null,
    detected: s.radar.entities.filter(e => e.insideFov && e.insideDetectionRange).length,
    level, entityId: a?.entityId ?? null, entityType: a?.type ?? null, distanceM: confirmed ? raw!.geographicDistanceM : null,
    ttcS: confirmed && track?.ttc.status === 'VALID' ? track.ttc.seconds : null,
    quality: confirmed ? 'CONFIRMED · synthetic' : a ? 'UNKNOWN · không xác nhận' : ready ? 'synthetic' : 'UNKNOWN',
    episode: en?.episode ? `${en.episode.phase} · ${en.episode.evidence}` : 'Không có',
    candidate: en?.episode?.candidate.status ?? en?.normalCandidate?.status ?? 'Không có',
    voiceConnected: source.voice?.enabled ?? false };
}
const text = (v: number | null, unit: string, digits = 0) => v === null || !Number.isFinite(v) ? 'UNKNOWN' : `${v.toFixed(digits)}${unit}`;
const css = `
.journey-workspace:has(>.journey-radar-hud)>[data-testid="immersive-journey"]{bottom:200px}
.journey-workspace:has(>.journey-radar-hud)>[data-testid="compact-journey"]{bottom:64px}
.journey-radar-hud{position:absolute;inset:auto 0 0;height:200px;box-sizing:border-box;overflow:auto;border-top:2px solid #22d3ee;background:#071222;color:#e2e8f0;padding:8px 12px;font-size:12px;line-height:1.35;z-index:15;overflow-wrap:anywhere}
.journey-radar-hud *{box-sizing:border-box}.journey-radar-hud p{margin:3px 0}.journey-radar-hud h2{font-weight:700;color:#a5f3fc;font-size:12px;margin:0}
.journey-radar-hud[data-level="EMERGENCY"]{border-color:#fb7185;background:#351222}.journey-radar-hud dl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:2px 8px;margin:5px 0}.journey-radar-hud dt{color:#94a3b8}.journey-radar-hud dd{margin:0;font-weight:600}
.journey-radar-hud details>summary{cursor:pointer;min-height:44px;padding:10px 0}.journey-radar-hud :focus-visible{outline:3px solid #fde68a;outline-offset:-3px}
.journey-radar-hud[data-compact="true"]{height:64px;padding:4px 8px;font-size:11px}.journey-radar-hud[data-compact="true"] p{margin:1px 0}
`;
export function JourneyRadarHud({ model, compact = false }: { model: JourneyRadarView; compact?: boolean }) {
  const element=useRef<HTMLElement>(null);
  return <Profiler id="journey-radar-hud" onRender={(_id,_phase,duration)=>{if(element.current)element.current.dataset.renderMs=duration.toFixed(3);}}><section ref={element} className="journey-radar-hud" data-testid="journey-radar-hud" data-level={model.level} data-compact={compact} data-tick={model.nowMs ?? 'unknown'} aria-label="Radar QA trong chuyến đi" aria-live="off">
    <style>{css}</style>
    <h2>RADAR QA · MÔ PHỎNG {compact ? '' : '— không phát hiện thực tế'}</h2>
    <p data-testid="journey-radar-level"><strong>{model.level}</strong> · {model.status}{compact ? ` · ${model.detected ?? 'UNKNOWN'} entity` : ` · t=${model.nowMs ?? 'UNKNOWN'} ms`}</p>
    {compact ? <p>{model.entityType ?? model.reason} · {text(model.distanceM, ' m')} · TTC {text(model.ttcS, ' s', 2)}</p> : <>
      <dl><div><dt>Tốc độ / Hướng</dt><dd>{text(model.speedKmh, ' km/h')} / {text(model.headingDeg, '°')}</dd></div><div><dt>FOV / Phạm vi</dt><dd>{text(model.fov, '°')} / {text(model.rangeM, ' m')}</dd></div><div><dt>Visual / Voice</dt><dd>{text(model.visualM, ' m')} / {text(model.voiceM, ' m')}</dd></div></dl>
      <p data-testid="journey-radar-hazard">{model.entityType ?? 'Chưa có hazard hiện tại'} · {text(model.distanceM, ' m')} · TTC {text(model.ttcS, ' s', 2)} · {model.quality}</p>
      <details><summary aria-label="Chi tiết Radar QA">Chi tiết Radar QA · {model.detected ?? 'UNKNOWN'} entity trong cone</summary><p>{model.reason} · {model.entityId ?? 'Không có entity'} · Episode {model.episode}</p><p>Candidate {model.candidate} · {model.voiceConnected ? 'ACK consumer. Đối chiếu log Voice để phân biệt ACK thủ công và Speech COMPLETED; chưa xác minh âm thanh loa.' : 'ACK chỉ mô phỏng; không có âm thanh.'} UNKNOWN không có nghĩa an toàn. Cone chi tiết ở panel QA.</p></details>
    </>}
  </section></Profiler>;
}
/** The stable Journey slot has no source in normal App, and never owns simulation state. */
export function JourneyRadarSlot({ tripId, mode }: { tripId: string | undefined; mode: 'full' | 'mini' | 'pip' }) {
  const source = useContext(JourneyRadarSourceContext);
  const allowed = radarQaAllowed({ protocol: location.protocol, hostname: location.hostname, pathname: location.pathname,
    api: import.meta.env.VITE_API_BASE_URL, key: import.meta.env.VITE_HERE_API_KEY, navigation: import.meta.env.VITE_LOCAL_NAVIGATION_ENABLED });
  const binding = useRef<{ activationId: number; tripId: string } | null>(null);
  const latest = useRef(source); latest.current = source;
  useEffect(() => {
    if (!source?.enabled || !allowed) { binding.current = null; return; }
    if (!tripId || binding.current && binding.current.activationId === source.activationId && binding.current.tripId !== tripId) { source.disable(); return; }
    binding.current = { activationId: source.activationId, tripId };
  }, [source, allowed, tripId]);
  useEffect(() => () => { if (latest.current?.enabled) latest.current.disable(); }, []);
  const sameTrip = !binding.current || binding.current.activationId !== source?.activationId || binding.current.tripId === tripId;
  if (!allowed || !source?.enabled || !tripId || !sameTrip || mode === 'pip') return null;
  return <JourneyRadarHud model={journeyRadarView(source)} compact={mode === 'mini'} />;
}
