import { Profiler, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createSimulation, resetSimulation, replaySimulation, simulationAction, simulationLogical, SCENARIOS, SIMULATION_LABEL,
  type SimAction, type Scenario, type SimEntity, type Fault, type Simulation } from './radarSimulator';
import './radarSimulator.css';
import type { RadarAckDispatcher } from '@/services/radarVoice';

const n = (value: number | null | undefined, digits = 2) => value == null ? 'UNKNOWN' : value.toFixed(digits);
const nullable = (text: string) => text === '' ? null : Number(text);
interface SimulatorProps { onSnapshot?: (snapshot: Simulation | null) => void; onVoiceBridge?: (dispatch: RadarAckDispatcher | null) => void; voiceConnected?: boolean }
function Simulator({ onSnapshot, onVoiceBridge, voiceConnected = false }: SimulatorProps) {
  const [sim, setSim] = useState(() => createSimulation()), [selected, setSelected] = useState('hazard'), [kind, setKind] = useState<SimEntity['type']>('ROAD_HAZARD');
  const [view, setView] = useState(300), [page, setPage] = useState(0);
  const renderMetric = useRef<HTMLOutputElement>(null);
  useLayoutEffect(() => { onSnapshot?.(sim); }, [sim, onSnapshot]);
  useEffect(() => () => { onSnapshot?.(null); }, [onSnapshot]);
  useLayoutEffect(() => {
    onVoiceBridge?.((runId, ack) => setSim(s => {
      if (s.encounterState.runId !== runId) return s;
      const next = simulationAction(s, { type: 'ack', eventId: ack.eventId, disposition: ack.disposition });
      // Record the resume through the existing action contract so replay retains every later tick.
      return s.running ? simulationAction(next, { type: 'start' }) : next;
    }));
    return () => onVoiceBridge?.(null);
  }, [onVoiceBridge]);
  const act = (a: SimAction) => setSim(s => simulationAction(s, a));
  useEffect(() => {
    if (!sim.running) return;
    const timer = window.setInterval(() => setSim(s => simulationAction(s, { type: 'tick' })), 100);
    return () => window.clearInterval(timer);
  }, [sim.running]);
  const chosen = sim.entities.find(e => e.id === selected) ?? sim.entities[0];
  const patch = (value: Partial<Omit<SimEntity, 'id'>>) => { if (chosen) act({ type: 'entity', id: chosen.id, patch: value }); };
  const c = sim.radar.configuration, es = sim.encounterState.encounters;
  const candidates = es.flatMap(e => [e.normalCandidate, e.episode?.candidate].filter(v => !!v));
  const first = Math.min(page, Math.max(0, Math.ceil(sim.entities.length / 25) - 1)) * 25;
  const xy = (x: number, y: number) => [(x - sim.ego.x) * 500 / view, -(y - sim.ego.y) * 500 / view];
  const point = (degrees: number) => [Math.sin(degrees * Math.PI / 180) * 500, -Math.cos(degrees * Math.PI / 180) * 500];
  const degree = sim.radar.inputValidation.valid ? sim.ego.headingDeg : null;
  const left = degree === null || !c ? null : point(degree - c.halfFovDeg), right = degree === null || !c ? null : point(degree + c.halfFovDeg);
  return <Profiler id="radar-qa" onRender={(_id, _phase, duration) => { if (renderMetric.current) renderMetric.current.textContent = duration.toFixed(3) + ' ms · React actualDuration, commit này'; }}>
    <section className="radar-qa" aria-label="Radar Simulator" data-testid="radar-simulator">
      <h2>Radar Simulator · ba Core tích hợp</h2>
      <p role="note" className="rq-label">{SIMULATION_LABEL}</p>
      <p>{voiceConnected ? 'Chỉ dữ liệu tổng hợp. Voice QA dùng bộ điều phối chung; xem log callback, chưa xác minh loa. Không GPS thật, camera hoặc mạng dịch vụ.' : 'Chỉ dữ liệu tổng hợp. Không GPS thật, camera, mạng dịch vụ hoặc âm thanh.'} Bán kính mỗi thân xe mẫu: 1 m; mọi tham số chỉ dành cho mô phỏng.</p>
      <div className="rq-card rq-toolbar">
        <label>Kịch bản Radar<select aria-label="Kịch bản Radar" value={sim.scenario} onChange={e => { const id = e.target.value as Scenario; setSim(s => resetSimulation(s, id)); setSelected(''); setPage(0); }}>{SCENARIOS.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></label>
        <div className="rq-buttons">
          <button onClick={() => act({ type: sim.running ? 'pause' : 'start' })}>{sim.running ? 'Pause' : sim.actions.length ? 'Resume' : 'Start'}</button>
          <button onClick={() => act({ type: 'step', ms: 100 })}>Bước 100 ms</button>
          <button onClick={() => act({ type: 'step', ms: 1000 })}>Bước 1 giây</button>
          <button onClick={() => { setSim(s => resetSimulation(s)); setSelected(''); setPage(0); }}>Reset Radar</button>
          <button disabled={sim.running} onClick={() => setSim(s => replaySimulation(s))}>Replay actions</button>
        </div>
        <output data-testid="simulation-clock">{sim.nowMs} ms · {sim.running ? 'RUNNING' : 'PAUSED'} · revision {sim.revision}</output>
        <p>Mỗi chỉnh input tạm dừng auto và đánh giá 1 bước 100 ms; ACK giữ nguyên clock. Auto chạy bước cố định 100 ms, không lấy delta wall clock. Pause dừng auto; Bước vẫn là thao tác tay.</p>
        <p role="status" aria-label="Trạng thái Simulator">{sim.message || 'Sẵn sàng'} · {sim.actions.length}/2000 actions · {sim.events.length}/200 events · Reset đã hủy {sim.resetCancelled} candidate cũ</p>
      </div>
      <div className="rq-grid">
        <div className="rq-card">
          <h3>Xe và chất lượng input</h3>
          <label>Tốc độ xe (km/h)<input type="number" min="0" max="500" step="0.01" value={sim.ego.speedKmh ?? ''} onChange={e => act({ type: 'speed', value: nullable(e.target.value) })}/></label>
          <label>Thanh tốc độ xe<input type="range" min="0" max="120" step="0.01" value={Math.min(120, sim.ego.speedKmh ?? 0)} onChange={e => act({ type: 'speed', value: Number(e.target.value) })}/></label>
          <div className="rq-buttons">{[0, 35, 40, 60, 60.01, 80, 80.01, 100].map(v => <button key={v} aria-label={'Đặt tốc độ ' + v} onClick={() => act({ type: 'speed', value: v })}>{v}</button>)}</div>
          <label>Hướng xe (độ)<select aria-label="Hướng xe (độ)" value={sim.ego.headingDeg ?? 'unknown'} onChange={e => act({ type: 'heading', value: e.target.value === 'unknown' ? null : Number(e.target.value) })}>{[0, 90, 180, 270, 359].map(v => <option key={v} value={v}>{v}°</option>)}<option value="unknown">UNKNOWN</option></select></label>
          <label>Chất lượng GPS tổng hợp<select aria-label="Chất lượng GPS tổng hợp" value={sim.fault} onChange={e => act({ type: 'fault', value: e.target.value as Fault })}><option value="good">Recovery / hợp lệ</option><option value="heading">Heading unavailable</option><option value="stale">Stale 1500 ms</option><option value="jitter">Position jitter ±2 m / accuracy 8 m</option><option value="jump">GPS jump 300 m</option></select></label>
          <label>Khung nhìn (m)<select aria-label="Khung nhìn (m)" value={view} onChange={e => setView(Number(e.target.value))}><option value="300">300 m</option><option value="1000">1000 m</option></select></label>
          <dl data-testid="radar-configuration"><dt>Đang đánh giá</dt><dd>{n(sim.radar.configuration?.effectiveSpeedKmh)} km/h · hướng {degree === null ? 'UNKNOWN' : degree + '°'}</dd><dt>FOV tổng</dt><dd>{n(c?.totalFovDeg, 0)}°</dd><dt>Detection range</dt><dd>{n(c?.detectionRangeM, 0)} m</dd><dt>Visual / Voice</dt><dd>{n(c?.visualThresholdM, 0)} / {n(c?.voiceThresholdM, 0)} m</dd><dt>Radar / Collision / Encounter</dt><dd>{sim.radar.status} / {sim.collision.status} / {sim.encounter.status}</dd><dt>Đúng cone + range / loại hoặc ngoài vùng</dt><dd>{sim.radar.entities.filter(e => e.insideFov && e.insideDetectionRange).length} / {sim.radar.entities.filter(e => !e.insideFov || !e.insideDetectionRange).length}</dd></dl>
          <p>{sim.radar.inputValidation.issues.map(i => i.code).join(' · ') || 'Chất lượng chỉ được xác nhận trong fixture'}</p>
        </div>
        <div className="rq-card rq-view">
          <svg role="img" aria-label="Radar cone tổng hợp; bảng bên dưới cung cấp kết quả dạng chữ" viewBox="-520 -520 1040 1040" data-testid="radar-svg">
            <circle r="500" fill="#0a1c2c" stroke="#53718a" strokeDasharray="8 8"/>
            <path d="M-500 0H500M0 -500V500" stroke="#294356"/>
            {left && right && <path data-testid="radar-cone" data-fov={c?.totalFovDeg} d={`M0 0L${left.join(' ')}A500 500 0 0 1 ${right.join(' ')}Z`} fill="#22d3ee22" stroke="#67e8f9" strokeWidth="3"/>}
            <text x="10" y="-485" fill="#9fb5ce" fontSize="24">BẮC · Khung {view} m / detection {c?.detectionRangeM ?? 'UNKNOWN'} m</text>
            {degree === null ? <g><circle r="14" fill="#475569"/><text x="-6" y="7" fill="white" fontSize="20">?</text></g> : <g transform={`rotate(${degree})`}><path d="M0 -16L-10 12L0 6L10 12Z" fill="#67e8f9" stroke="white"/></g>}
            {sim.entities.filter(e => e.present).map(e => { const [x, y] = xy(e.x, e.y); const raw = sim.radar.entities.find(r => r.entityId === e.id), hit = sim.collision.tracks.find(t => t.entityId === e.id); const color = hit?.emergencyEligible ? '#fb7185' : raw?.voiceEligible ? '#fbbf24' : raw?.visualEligible ? '#67e8f9' : '#94a3b8';
              return Math.abs(x) > 500 || Math.abs(y) > 500 ? null : <g key={e.id} data-testid={'radar-dot-' + e.id} transform={`translate(${x} ${y})`}><circle r={chosen?.id === e.id ? 12 : 7} fill={color} stroke="white"/><title>{e.id} · {raw?.reason ?? raw?.warning} · {n(raw?.geographicDistanceM)} m</title>{sim.entities.length <= 10 && <text x="15" y="-12" fill={color} fontSize="23">{e.id}</text>}</g>; })}
          </svg>
          <p>Cone được cắt theo khung nhìn {view} m; detection range vẫn {c?.detectionRangeM ?? 'UNKNOWN'} m. Cone không chứng minh cùng làn hoặc phát hiện bằng cảm biến. Chấm ngoài khung vẫn có kết quả trong bảng.</p>
          <p>Render: <output ref={renderMetric} data-testid="radar-render-metric">Chờ commit</output></p>
          <div aria-label="Cảnh báo Radar hiện tại" data-testid="radar-active-alerts" className="rq-alerts">{sim.encounter.activeAlerts.length ? sim.encounter.activeAlerts.map(a => <p key={a.encounterId} className={a.level === 'EMERGENCY' ? 'rq-emergency' : ''}>{a.entityId} · {a.level} · {a.confirmation} · {n(a.distanceM)} m · TTC {n(a.ttcS)}{a.ttcS === null ? '' : ' s'}</p>) : <p>Không có cảnh báo đủ điều kiện; xem quality và lý do loại.</p>}</div>
          <p>{sim.encounter.capacitySignals.length > 0 ? 'CAPACITY / DEGRADED: ' + JSON.stringify(sim.encounter.capacitySignals) : 'Capacity không bị chặn'}</p>
        </div>
      </div>
      <div className="rq-card">
        <h3>Entity synthetic · điều khiển vị trí và track</h3>
        <div className="rq-edit">
          <label>Entity đang sửa<select aria-label="Entity đang sửa" value={chosen?.id ?? ''} onChange={e => setSelected(e.target.value)}><option value="" disabled>Chưa có entity</option>{sim.entities.map(e => <option key={e.id} value={e.id}>{e.id} · {e.type}</option>)}</select></label>
          {chosen && <><label>Đông entity (m)<input type="number" step="0.01" value={chosen.x} onChange={e => { if (e.target.value !== '') patch({ x: Number(e.target.value) }); }}/></label><label>Bắc entity (m)<input type="number" step="0.01" value={chosen.y} onChange={e => { if (e.target.value !== '') patch({ y: Number(e.target.value) }); }}/></label>
            <label>Tốc độ entity (km/h)<input type="number" disabled={chosen.type!=='DYNAMIC_OBJECT'} value={chosen.speedKmh ?? ''} onChange={e => patch({ speedKmh: nullable(e.target.value) })}/></label><label>Hướng entity (độ)<input type="number" disabled={chosen.type!=='DYNAMIC_OBJECT'} value={chosen.headingDeg ?? ''} onChange={e => patch({ headingDeg: nullable(e.target.value) })}/></label>
            <label>Bán kính entity synthetic (m)<input type="number" step="0.1" value={chosen.radiusM ?? ''} onChange={e => patch({ radiusM: nullable(e.target.value) })}/></label>
            <label>Chất lượng entity<select aria-label="Chất lượng entity" value={chosen.quality} onChange={e => patch({ quality: e.target.value as SimEntity['quality'] })}><option value="simulation">simulation</option><option value="unknown">unknown</option></select></label>
            <label><input type="checkbox" checked={chosen.present} onChange={e => patch({ present: e.target.checked })}/>Hiện entity</label><label><input type="checkbox" checked={chosen.missingVelocity} onChange={e => patch({ missingVelocity: e.target.checked })}/>Thiếu velocity động</label>
            <button onClick={() => act({ type: 'remove', id: chosen.id })}>Xóa entity mẫu</button></>}
          <label>Loại fixture thêm<select aria-label="Loại fixture thêm" value={kind} onChange={e => setKind(e.target.value as SimEntity['type'])}>{['TRAFFIC_SIGN', 'ROAD_HAZARD', 'STATIC_OBSTACLE', 'DYNAMIC_OBJECT'].map(t => <option key={t}>{t}</option>)}</select></label><button onClick={() => act({ type: 'add', entityType: kind })}>Thêm entity fixture</button>
        </div>
        <p>Hướng/tốc độ track chỉ áp dụng DYNAMIC_OBJECT. Các nút tải sau thay danh sách bằng fixture có thể replay; encounter cũ được Core giữ hoặc hết hạn theo policy.</p>
        <div className="rq-buttons">{[10,100,500,1000].map(count=><button key={count} onClick={()=>{act({type:'load',count});setSelected('load-0000');setPage(0);}}>Tải {count} entity</button>)}</div>
      </div>
      <div className="rq-card"><h3>Radar / Collision / Encounter — kết quả thật từ Core</h3><p>now {sim.radar.evaluatedAtMs} / {sim.collision.evaluatedAtMs} / {sim.encounterState.lastNowMs}. Tất cả cùng tick.</p>
        <div className="rq-table" tabIndex={0} role="region" aria-label="Bảng kết quả Radar cuộn ngang"><table><thead><tr><th>Entity / nguồn</th><th>Distance / bearing / cone</th><th>Raw Visual / Voice / lý do</th><th>Collision / TTC / relative velocity</th><th>Encounter / episode</th></tr></thead><tbody>{sim.entities.slice(first, first + 25).map(e => { const r = sim.radar.entities.find(v => v.entityId === e.id), t = sim.collision.tracks.find(v => v.entityId === e.id), en = es.find(v => v.entityId === e.id); return <tr key={e.id} data-testid={'radar-row-' + e.id}><td>{e.id}<br/>{e.type}<br/>rdr04-fixture · {e.present ? 'present' : 'missing'}</td><td>{n(r?.geographicDistanceM)} m<br/>{n(r?.bearingDeg)}° · cone {r?.insideFov == null ? 'UNKNOWN' : String(r.insideFov)} · range {r?.insideDetectionRange == null ? 'UNKNOWN' : String(r.insideDetectionRange)}</td><td>Visual {String(r?.visualEligible ?? false)} / Voice {String(r?.voiceEligible ?? false)}<br/>{r ? r.reason ?? 'ELIGIBLE' : 'MISSING'}</td><td>{t?.risk ?? 'UNKNOWN'}<br/>TTC {t?.ttc.status ?? 'UNKNOWN'} · {n(t?.ttc.seconds)}{t?.ttc.seconds == null ? '' : ' s'}<br/>Tâm {n(t?.centerDistanceM)} m<br/>effective {n(t?.effectiveDistanceM)} m<br/>{t?.ttc.reason ?? 'MISSING'}<br/>u(E,N) {n(t?.relativeVelocityMps?.east)}, {n(t?.relativeVelocityMps?.north)} m/s<br/>Emergency {String(t?.emergencyEligible ?? false)}</td><td>{en ? <><code>{en.id}</code><br/>{en.lifecycle} · {en.level} · {en.quality}<br/>lastSeen {en.lastSeenAtMs}<br/>{en.episode ? `${en.episode.phase} · ${en.episode.evidence} · ${en.episode.id}` : 'No episode'}</> : 'No encounter'}</td></tr>; })}</tbody></table></div>
        <div className="rq-buttons"><button disabled={first === 0} onClick={() => setPage(v => Math.max(0, v - 1))}>Trang trước</button><span>{first + (sim.entities.length ? 1 : 0)}–{Math.min(first + 25, sim.entities.length)} / {sim.entities.length}</span><button disabled={first + 25 >= sim.entities.length} onClick={() => setPage(v => v + 1)}>Trang sau</button></div>
      </div>
      <div className="rq-card"><h3>{voiceConnected?'Voice candidate monitor — đối chiếu log Voice':'Voice candidate monitor — không phát âm thanh'}</h3><p>ELIGIBLE / PENDING / DELIVERED / CANCELLED / EXPIRED do Core quản lý. {voiceConnected?'DELIVERED là ACK consumer; log Voice phân biệt thao tác ACK thủ công và Speech COMPLETED. Chưa xác minh âm thanh loa.':'DELIVERED chỉ là SIMULATED ACK, không phải bằng chứng đã nghe âm thanh.'}</p>
        <ul aria-label="Voice candidates Radar">{candidates.slice(0, 25).map(ca => <li key={ca.id}><code>{ca.id}</code><p>{ca.kind} · <strong>{ca.status}</strong> · {ca.reason}</p><div className="rq-buttons">{(['accepted', 'delivered', 'cancelled'] as const).map(d => <button key={d} disabled={['DELIVERED', 'CANCELLED', 'EXPIRED'].includes(ca.status)} aria-label={`SIMULATED ACK ${d} ${ca.kind} ${ca.encounterId}`} onClick={() => act({ type: 'ack', eventId: ca.id, disposition: d })}>SIMULATED ACK {d}</button>)}</div></li>)}</ul><p>{candidates.length} candidate; hiển thị tối đa25; snapshot chứa đầy đủ.</p>
      </div>
      <details className="rq-card"><summary>Event log ({sim.events.length}/200)</summary><ol aria-label="Event log Radar">{sim.events.map((e, i) => <li key={i}><code>{e.tick} · {e.kind} · {e.detail}</code></li>)}</ol></details>
      <details className="rq-card"><summary>Snapshot Core và replay actions (chỉ RAM)</summary><pre data-testid="radar-snapshot">{JSON.stringify(simulationLogical(sim))}</pre><pre data-testid="radar-actions">{JSON.stringify(sim.actions)}</pre></details>
    </section>
  </Profiler>;
}
export function RadarSimulatorPanel({ onSnapshot, onVoiceBridge, voiceConnected }: SimulatorProps = {}) {
  const allowed = ['127.0.0.1', 'localhost'].includes(location.hostname) && import.meta.env.VITE_API_BASE_URL === 'http://127.0.0.1:5319/api' &&
    import.meta.env.VITE_HERE_API_KEY === 'fixture-here-key-not-for-live-use' && import.meta.env.VITE_LOCAL_NAVIGATION_ENABLED === 'true';
  return allowed ? <Simulator onSnapshot={onSnapshot} onVoiceBridge={onVoiceBridge} voiceConnected={voiceConnected}/> : <section className="radar-qa" role="alert">Radar QA bị khóa: chỉ chạy trong cấu hình fixture loopback đã cô lập.</section>;
}
