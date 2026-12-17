import { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { evaluateRoadSafety, type RoadSafetySource, type SafetyCatalog, type SafetyVehicle } from '../services/roadSafety';
import { createRoadSafetyFixture } from './roadSafetyFixture';
import { RoadSafetySourcePanel } from './RoadSafetySourcePanel';
import { RadarSimulatorPanel } from './RadarSimulatorPanel';

const fixture = createRoadSafetyFixture();
const source: RoadSafetySource = fixture.source;
const meters = (m: number) => Math.round(m).toLocaleString('vi-VN') + ' m';
const button = 'min-h-11 rounded-xl border border-cyan-300/25 bg-slate-900 px-3 py-2 text-sm text-cyan-100 hover:bg-cyan-300/15 focus-visible:outline-2 focus-visible:outline-cyan-200';
const card = 'rounded-2xl border border-white/15 bg-slate-900/95 p-4';
function LimitSign({ value, label }: { value: number | null; label: string }) {
  return <div role="img" aria-label={label} className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border-[6px] border-red-500 bg-white text-2xl font-bold text-slate-950">{value ?? '—'}</div>;
}
export function Preview() {
  const [catalog, setCatalog] = useState<SafetyCatalog | null>(null), [loading, setLoading] = useState(true);
  const [remaining, setRemaining] = useState(1200), [vehicle, setVehicle] = useState<SafetyVehicle>('scooter'), [scenario, setScenario] = useState('normal'), [speed, setSpeed] = useState(35);
  const [tab, setTab] = useState<'sample' | 'source' | 'radar'>('sample'), [running, setRunning] = useState(false), [elapsed, setElapsed] = useState(0);
  const simulatedNow = fixture.now + elapsed;
  useEffect(() => {
    if (!running) return;
    let last = performance.now();
    const timer = window.setInterval(() => { const now=performance.now(), dt=Math.min(1000,Math.max(0,now-last)); last=now; setRemaining(value=>Math.max(-200,value-50/3.6*dt/1000)); setElapsed(value=>value+dt); },100);
    const visibility = () => { if(document.hidden) setRunning(false); }; document.addEventListener('visibilitychange',visibility);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange',visibility); };
  }, [running]);
  useEffect(()=>{ if(remaining<=-200) setRunning(false); },[remaining]);
  const jump = (value: number) => { setRunning(false); setRemaining(value); };
  useEffect(() => { const c = new AbortController(); source.load(fixture.route, c.signal).then(v => { if (!c.signal.aborted) { setCatalog(v); setLoading(false); } }); return () => c.abort(); }, []);
  const result = useMemo(() => {
    const p = {...fixture.position(remaining),timestamp:simulatedNow}, c = catalog ? structuredClone(catalog) : null;
    if (scenario === 'opposite') p.heading = (p.heading! + 180) % 360;
    if (scenario === 'parallel') p.roadLinkId = 'parallel-link';
    if (scenario === 'layer') p.layer = 'bridge';
    if (scenario === 'stale') p.timestamp -= 16000;
    if (scenario === 'accuracy') p.accuracyM = 80;
    if (scenario === 'expired' && c) c.validUntil = simulatedNow;
    return evaluateRoadSafety(fixture.route, c, p, vehicle, simulatedNow, scenario === 'live' ? 'live' : 'fixture');
  }, [catalog, remaining, scenario, vehicle, simulatedNow]);
  const position = fixture.position(remaining), anchor = fixture.anchorAt(position.routeDistanceM);
  const a = fixture.route.points[anchor.edgeIndex], b = fixture.route.points[anchor.edgeIndex + 1];
  const xy = (lat: number, lng: number) => [100 + (lng - 106) / .006 * 540, 420 - (lat - 10) / .012 * 320];
  const current = xy(a[0] + (b[0] - a[0]) * anchor.fraction, a[1] + (b[1] - a[1]) * anchor.fraction);
  const nearest = result.alerts[0];
  const stateText = loading ? 'Đang nạp bộ mẫu…' : result.status === 'unavailable' ? 'Chưa có dữ liệu biển hợp lệ cho tình huống này.' : result.status === 'uncertain' ? 'Chưa xác định chắc đường hoặc hướng xe; tạm dừng cảnh báo.' : nearest ? `Còn ${meters(nearest.distanceM)} · ${nearest.event.label}` : 'Chưa có biển cần cảnh báo trong 1 km.';
  return <main className="min-h-dvh bg-slate-950 p-4 text-slate-100 sm:p-6">
    <header className="mx-auto mb-5 max-w-6xl"><p className="text-xs font-semibold tracking-widest text-cyan-200">NOVAWAY · KIỂM LOGIC CẢNH BÁO</p><h1 className="mt-1 text-2xl font-bold">Tiếp cận biển trên tuyến mẫu</h1><p role="note" className="mt-3 rounded-xl border border-amber-300/40 bg-amber-300/10 p-3 text-sm text-amber-100">{tab!=='source' ? 'MÔ PHỎNG — biển, tuyến, vị trí và tốc độ đều là dữ liệu mẫu. Không phải camera phát hiện biển hoặc dữ liệu đường thật.' : 'NGUỒN CHƯA KIỂM CHỨNG — dữ liệu tải từ nguồn không tự trở thành giới hạn tốc độ hoặc cảnh báo hợp lệ.'}</p><div aria-label="Chọn phần kiểm thử" className="mt-3 flex gap-3"><button type="button" aria-pressed={tab==='sample'} onClick={()=>setTab('sample')} className={button}>Tiếp cận biển mẫu</button><button type="button" aria-pressed={tab==='source'} onClick={()=>{setRunning(false);setTab('source');}} className={button}>Kiểm nguồn dữ liệu</button></div></header>
    <div className="mx-auto mb-4 max-w-6xl"><button type="button" aria-pressed={tab==='radar'} onClick={()=>{setRunning(false);setTab('radar');}} className={button}>Radar Simulator</button></div>
    {tab==='radar' ? <RadarSimulatorPanel/> : tab==='source' ? <RoadSafetySourcePanel/> : <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
      <section aria-label="Sơ đồ cảnh báo mẫu" className="relative h-[530px] self-start overflow-hidden rounded-3xl border border-cyan-300/25 bg-[#0b1d2c]">
        <svg role="img" aria-label="Sơ đồ tuyến cong tổng hợp, không phải bản đồ thực" viewBox="0 0 760 500" className="absolute inset-0 h-full w-full">
          <defs><pattern id="grid" width="38" height="38" patternUnits="userSpaceOnUse"><path d="M 38 0 L 0 0 0 38" fill="none" stroke="#ffffff09"/></pattern></defs><rect width="760" height="500" fill="url(#grid)"/>
          <polyline points={fixture.route.points.map(p => xy(p[0], p[1]).join(',')).join(' ')} fill="none" stroke="#09212d" strokeWidth="26" strokeLinejoin="round"/><polyline points={fixture.route.points.map(p => xy(p[0], p[1]).join(',')).join(' ')} fill="none" stroke="#22d3ee" strokeWidth="8" strokeLinejoin="round"/>
          {result.alerts.map(item => { const e = item.event, p = fixture.route.points[e.anchor.edgeIndex], q = fixture.route.points[e.anchor.edgeIndex + 1], [x,y] = xy(p[0] + (q[0] - p[0]) * e.anchor.fraction, p[1] + (q[1] - p[1]) * e.anchor.fraction); return <g key={e.id} transform={`translate(${x},${y})`}><circle r="16" fill="white" stroke="#ef4444" strokeWidth="4"/><text textAnchor="middle" dy="5" fontSize="12" fontWeight="bold" fill="#020617">{e.limitKmh ?? '!'}</text></g>; })}
          <circle cx={current[0]} cy={current[1]} r="12" fill="#22d3ee" stroke="white" strokeWidth="4"/>
        </svg>
        <div role="status" aria-label="Cảnh báo sắp tới" className="absolute left-4 right-32 top-4 rounded-2xl border border-cyan-200/30 bg-slate-950/95 p-4 text-base font-semibold sm:text-lg">{stateText}</div>
        <aside aria-label="Tốc độ và giới hạn mẫu" className="absolute right-3 top-4 w-[100px] rounded-2xl border border-white/15 bg-slate-950/95 p-3 text-center"><p className="text-2xl font-bold text-cyan-200">{speed}</p><p className="mb-3 text-xs text-slate-400">km/h · mẫu</p><LimitSign value={result.currentLimit} label={'Giới hạn hiện tại: ' + (result.currentLimit ?? 'Chưa có dữ liệu')} /><p className="mt-2 text-xs">{result.currentLimit === null ? 'Chưa có dữ liệu' : 'Đang áp dụng'}</p></aside>
        <div className="absolute bottom-4 left-4 right-4 space-y-2">
          <div aria-label="Giới hạn sắp tới" className="rounded-xl border border-white/15 bg-slate-950/95 p-3 text-sm">{result.upcomingLimit ? <>Sắp tới <strong className="text-lg text-amber-200">{result.upcomingLimit.event.limitKmh} km/h</strong> · {meters(result.upcomingLimit.distanceM)}<span className="ml-2 text-slate-400">Chưa áp dụng tại vị trí hiện tại.</span></> : 'Chưa có giới hạn sắp tới hợp lệ trong 1 km.'}</div>
          <ol aria-label="Các biển phía trước" className="grid gap-2 sm:grid-cols-3">{result.alerts.map(item => <li key={item.event.id} data-testid={'sign-' + item.event.id} className="rounded-xl border border-white/15 bg-slate-950/95 p-3 text-sm"><strong className="block text-cyan-200">{meters(item.distanceM)}</strong>{item.event.label}</li>)}</ol>
        </div>
      </section>
      <aside aria-label="Điều khiển kiểm thử" className="space-y-3">
        <section className={card}><h2 className="font-semibold">Đưa xe tới từng mốc</h2><div className="my-3 flex flex-wrap gap-2"><button type="button" onClick={()=>{setSpeed(50);setRunning(value=>!value);}} disabled={remaining<=-200} className={button}>{running ? 'Tạm dừng mô phỏng' : 'Chạy mô phỏng 50 km/h'}</button><button type="button" onClick={()=>{jump(1200);setElapsed(0);}} className={button}>Đặt lại mô phỏng</button></div><div className="mt-3 grid grid-cols-2 gap-2">{[[1200,'1.200 m'],[1001,'1.001 m'],[1000,'1.000 m'],[800,'800 m'],[780,'780 m · ba biển'],[450,'450 m'],[-1,'Qua biển 40']] .map(([value,label]) => <button key={value} type="button" onClick={() => jump(Number(value))} className={button}>{label}</button>)}</div>
          <label className="mt-4 block text-sm" htmlFor="distance">Khoảng cách tới biển 40: <strong>{meters(remaining)}</strong></label><input id="distance" aria-label="Khoảng cách tới biển 40" type="range" min="-200" max="1400" step="1" value={remaining} onChange={e=>jump(Number(e.target.value))} className="mt-3 w-full accent-cyan-300"/></section>
        <section className={card}><label className="block text-sm" htmlFor="vehicle">Phương tiện mẫu</label><select id="vehicle" value={vehicle} onChange={e=>setVehicle(e.target.value as SafetyVehicle)} className="mt-2 min-h-11 w-full rounded-xl border border-white/20 bg-slate-950 px-3"><option value="scooter">Xe máy</option><option value="car">Ô tô</option></select>
          <label className="mt-4 block text-sm" htmlFor="scenario">Tình huống kiểm</label><select id="scenario" value={scenario} onChange={e=>setScenario(e.target.value)} className="mt-2 min-h-11 w-full rounded-xl border border-white/20 bg-slate-950 px-3">{[['normal','Đúng tuyến và hướng'],['opposite','Xe đi ngược hướng tuyến'],['parallel','Xe trên đường bên cạnh'],['layer','Xe ở tầng đường khác'],['stale','GPS cũ hơn 15 giây'],['accuracy','Sai số GPS 80 m'],['expired','Catalog hết hạn'],['live','Chặn bộ mẫu ở chế độ thật']].map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></section>
        <section className={card}><label className="text-sm" htmlFor="speed">Tốc độ mẫu: {speed} km/h</label><input id="speed" aria-label="Tốc độ mẫu" type="range" min="0" max="100" value={speed} disabled={running} onChange={e=>setSpeed(Number(e.target.value))} className="mt-3 w-full accent-cyan-300"/><p className="mt-2 text-xs text-slate-400">Không dùng tốc độ xe để suy ra giới hạn. Màn này chưa tích hợp voice cảnh báo.</p></section>
      </aside>
    </div>}
  </main>;
}
createRoot(document.getElementById('root')!).render(<Preview />);
