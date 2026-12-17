import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'framer-motion';
import { AuthProvider } from '@/contexts/AuthContext';
import { TooltipProvider } from '@/components/ui/tooltip';
import { JourneySafetyContext } from '@/contexts/journeySafetyContext';
import type { JourneySafetyContext as Context, JourneySafetySnapshot, JourneySafetySource } from '@/services/journeySafety';
import { safetyBearing, safetyMeasure, type SafetyAnchor, type SafetyCatalog, type SafetyEvent, type SafetyRoute } from '@/services/roadSafety';
import { journeyTerrainVoiceSource } from '@/services/journeyVoice';
import App from '@/App';
import { JourneyRadarSourceContext, radarQaAllowed } from '@/components/journey/JourneyRadarHud';
import { RadarSimulatorPanel } from './RadarSimulatorPanel';
import type { Simulation } from './radarSimulator';
import '@/index.css';
import type { RadarAckDispatcher, RadarVoiceEvent } from '@/services/radarVoice';
import { playJourneyWelcome } from '@/services/journeyAudio';

// Separate entry only: synthetic GPS/road association; never imported by main.tsx.
if(!['127.0.0.1','localhost'].includes(location.hostname)||import.meta.env.VITE_API_BASE_URL!=='http://127.0.0.1:5319/api'||import.meta.env.VITE_HERE_API_KEY!=='fixture-here-key-not-for-live-use')throw Error('QA preview requires the isolated fixture runtime.');
let remaining=1001,speed=70,signal:JourneySafetySnapshot['turnSignal']='none',code='P.127(50)',scenario='ready';
let active:Context|null=null,receive:((s:JourneySafetySnapshot|null)=>void)|null=null;
const watchers=new Map<number,PositionCallback>();let next=0;
function fix():GeolocationPosition {
  const distance=Math.max(0,1001-remaining),points=active?.route.polyline??[[10.77,106.7],[10.78,106.7],[10.79,106.7]],route={points} as SafetyRoute,measure=safetyMeasure(route);
  let edge=measure.findIndex((m,i)=>i>0&&m>=distance)-1;if(edge<0)edge=points.length-2;
  const f=Math.max(0,Math.min(1,(distance-measure[edge])/(measure[edge+1]-measure[edge])));
  return {timestamp:Date.now(),coords:{latitude:points[edge][0]+(points[edge+1][0]-points[edge][0])*f,longitude:points[edge][1]+(points[edge+1][1]-points[edge][1])*f,accuracy:scenario==='gps'?100:5,speed:scenario==='speed'?null:speed/3.6,heading:0,altitude:null,altitudeAccuracy:null,toJSON:()=>({})},toJSON:()=>({})};
}
Object.defineProperty(navigator,'geolocation',{configurable:true,value:{getCurrentPosition:(s:PositionCallback)=>s(fix()),watchPosition:(s:PositionCallback)=>{const id=++next;watchers.set(id,s);s(fix());return id;},clearWatch:(id:number)=>watchers.delete(id)}});
function publish(){
  for(const watcher of watchers.values())watcher(fix());
  if(!active||!receive)return;
  if(scenario==='missing'){receive(null);return;}
  const now=Date.now(),both=['car','scooter'] as const;
  const route:SafetyRoute={id:active.route.id,points:active.route.polyline,edges:active.route.polyline.slice(1).map((_,i)=>({roadLinkId:'qa-link-'+i,layer:'ground',vehicles:[...both]}))},measure=safetyMeasure(route);
  const anchor=(m:number):SafetyAnchor=>{let i=measure.findIndex((v,i)=>i>0&&v>=m)-1;if(i<0)i=route.edges.length-1;return{edgeIndex:i,fraction:(m-measure[i])/(measure[i+1]-measure[i])};};
  function event(id:string,at:number,label:string,signCode:string,limitKmh?:number,end=measure.at(-1)!):SafetyEvent{
    const a=anchor(at),e=route.edges[a.edgeIndex];return{id,label,signCode,kind:limitKmh?'speed_limit':signCode.startsWith('P.')?'prohibition':'warning',anchor:a,roadLinkId:e.roadLinkId,layer:e.layer,appliesHeading:safetyBearing(route.points[a.edgeIndex],route.points[a.edgeIndex+1]),vehicles:[...both],validFrom:now-1000,validUntil:now+60000,...(limitKmh?{limitKmh,effectUntil:anchor(end)}:{})};
  }
  const dynamic=code.startsWith('P.127(')?Number(code.slice(6,-1)):undefined;
  const catalog:SafetyCatalog={version:'qa-integration-v1',source:'fixture',route,validFrom:now-1000,validUntil:now+60000,events:[event('current',0,'Giới hạn hiện tại 60','P.127(60)',60,1001),event('first',1001,dynamic?'Giới hạn phía trước '+dynamic:code==='P.123a'?'Cấm rẽ trái':code==='R.301b'?'Bắt buộc rẽ phải':'Biển nguy hiểm',code,dynamic,1121),event('bend',1061,'Khúc cua nguy hiểm sang trái','W.201a'),event('next',1121,'Giới hạn phía trước 30','P.127(30)',30)]};
  const distance=Math.max(0,1001-remaining),a=anchor(distance),edge=route.edges[a.edgeIndex];
  receive({catalog,position:{routeDistanceM:distance,timestamp:scenario==='stale'?now-16000:now,accuracyM:5,heading:safetyBearing(route.points[a.edgeIndex],route.points[a.edgeIndex+1]),roadLinkId:edge.roadLinkId,layer:scenario==='layer'?'bridge':edge.layer,confidence:1},turnSignal:signal});
}
const source:JourneySafetySource={subscribe:(context,listener)=>{active=context;receive=listener;publish();return()=>{if(receive===listener){receive=null;active=null;}};}};
const adapter={source,mode:'fixture' as const};
const audioLog:string[]=[],audioListeners=new Set<()=>void>();
if(window.speechSynthesis){
  const nativeSpeak=window.speechSynthesis.speak.bind(window.speechSynthesis);
  window.speechSynthesis.speak=u=>{
    function record(type:string){audioLog.push(type+' · '+u.text);if(audioLog.length>30)audioLog.shift();for(const notify of audioListeners)notify();}
    const start=u.onstart,end=u.onend,error=u.onerror;
    u.onstart=e=>{record('AUDIO_STARTED');start?.call(u,e);};u.onend=e=>{record('AUDIO_ENDED');end?.call(u,e);};u.onerror=e=>{record('AUDIO_ERROR');error?.call(u,e);};
    nativeSpeak(u);
  };
}
function Preview(){
  const [,redraw]=useState(0);
  const [radar,setRadar]=useState<{enabled:boolean;activationId:number;snapshot:Simulation|null;receivedAtMs?:number}>({enabled:false,activationId:0,snapshot:null});
  const [voiceEnabled,setVoiceEnabled]=useState(false),[voiceEvents,setVoiceEvents]=useState<RadarVoiceEvent[]>([]);
  const replaying=radar.snapshot?.message.startsWith('REPLAY_COMPLETE')??false;
  useEffect(()=>{if(replaying){welcome.current?.abort();setVoiceEnabled(false);}},[replaying]);
  const ack=useRef<RadarAckDispatcher|null>(null),holdWelcome=useRef<(()=>()=>void)|null>(null),welcome=useRef<AbortController|null>(null);
  const disableRadar=useCallback(()=>{welcome.current?.abort();setVoiceEnabled(false);setRadar(s=>s.enabled?{...s,enabled:false,snapshot:null}:s);},[]);
  const registerAck=useCallback((dispatch:RadarAckDispatcher|null)=>{ack.current=dispatch;},[]);
  const registerWelcome=useCallback((hold:(()=>()=>void)|null)=>{holdWelcome.current=hold;},[]);
  const recordVoice=useCallback((event:RadarVoiceEvent)=>setVoiceEvents(log=>[...log,event].slice(-120)),[]);
  const acknowledge=useCallback<RadarAckDispatcher>((runId,value)=>ack.current?.(runId,value),[]);
  const voiceBridge=useMemo(()=>({enabled:voiceEnabled&&!replaying,acknowledge,record:recordVoice,registerWelcomeHold:registerWelcome}),[voiceEnabled,replaying,acknowledge,recordVoice,registerWelcome]);
  useEffect(()=>()=>welcome.current?.abort(),[]);
  async function playWelcome(){
    if(!radar.enabled||!radarAllowed||!holdWelcome.current)return;
    welcome.current?.abort();const controller=new AbortController();welcome.current=controller;
    const release=holdWelcome.current();recordVoice({channel:'welcome',phase:'STARTED',wallMs:Date.now()});
    try{await playJourneyWelcome(controller.signal);recordVoice({channel:'welcome',phase:'COMPLETED',wallMs:Date.now()});}
    catch{recordVoice({channel:'welcome',phase:'CANCELLED',wallMs:Date.now()});}
    finally{release();if(welcome.current===controller)welcome.current=null;}
  }
  const probe=()=> (window as unknown as {__voiceProbe?:{controlled?:boolean;start?:()=>void;end?:()=>void;fail?:()=>void;late?:()=>void;finishWelcome?:()=>void;advanceClock?:()=>void}}).__voiceProbe;

  const activation=radar.activationId;
  const receiveRadar=useCallback((snapshot:Simulation|null)=>setRadar(s=>{
    if(!s.enabled||s.activationId!==activation)return s;
    if(snapshot&&s.snapshot&&(snapshot.serial<s.snapshot.serial||snapshot.serial===s.snapshot.serial&&snapshot.revision<s.snapshot.revision))return s;
    return {...s,snapshot,receivedAtMs:snapshot&&s.snapshot?.nowMs===snapshot.nowMs&&s.snapshot.encounterState.runId===snapshot.encounterState.runId?s.receivedAtMs:Date.now()};
  }),[activation]);
  const radarAllowed=radarQaAllowed({protocol:location.protocol,hostname:location.hostname,pathname:location.pathname,api:import.meta.env.VITE_API_BASE_URL,key:import.meta.env.VITE_HERE_API_KEY,navigation:import.meta.env.VITE_LOCAL_NAVIGATION_ENABLED});
  // Stable App element: source context subscribers update without remounting Journey/map.
  const app=useMemo(()=><MemoryRouter initialEntries={['/start-trip']}><MotionConfig reducedMotion="user"><TooltipProvider><AuthProvider><App/></AuthProvider></TooltipProvider></MotionConfig></MemoryRouter>,[]);
  const radarSource=useMemo(()=>({enabled:radar.enabled&&radarAllowed,activationId:radar.activationId,snapshot:radar.snapshot,receivedAtMs:radar.receivedAtMs,voice:voiceBridge,
    cursor:radar.snapshot?{runId:radar.snapshot.encounterState.runId,nowMs:radar.snapshot.nowMs,revision:radar.snapshot.revision}:null,disable:disableRadar}),[radar,radarAllowed,disableRadar,voiceBridge]);
  useEffect(()=>{const notify=()=>redraw(v=>v+1);audioListeners.add(notify);return()=>{audioListeners.delete(notify);};},[]);
  function update(work:()=>void){work();publish();redraw(v=>v+1);}
  return <JourneySafetyContext.Provider value={adapter}><JourneyRadarSourceContext.Provider value={radarSource}>{app}</JourneyRadarSourceContext.Provider>
    <style>{'[data-testid="journey-safety-qa"]:not([open]){top:50%;right:0;transform:translateY(-50%);width:32px}[data-testid="journey-safety-qa"]:not([open])>summary{display:grid;min-height:44px;place-items:center;padding:0;list-style:none}[data-testid="journey-safety-qa"]:not([open])>summary::-webkit-details-marker{display:none}[data-testid="journey-safety-qa"]:not([open]) .qa-expanded-label,[data-testid="journey-safety-qa"][open] .qa-collapsed-label{display:none}'}</style>
    <details data-testid="journey-safety-qa" className="fixed right-2 top-2 z-[100] max-w-[calc(100%-16px)] rounded-xl border border-amber-300 bg-slate-950 text-xs text-white" open><summary aria-label="KIỂM THỬ · GPS/NGUỒN BIỂN MÔ PHỎNG" className="cursor-pointer p-2 font-bold text-amber-200 focus-visible:outline-2 focus-visible:outline-cyan-200"><span className="qa-expanded-label">KIỂM THỬ · GPS/NGUỒN BIỂN MÔ PHỎNG</span><span className="qa-collapsed-label" aria-hidden="true">QA</span></summary><div className="grid max-h-[70dvh] w-80 max-w-full gap-2 overflow-y-auto p-3">
      <p>Cùng giao diện chuyến đi, TTS cục bộ thật; tài khoản/API giả lập. Không HERE hoặc camera.</p>
      <label>Mét tới biển đầu<input aria-label="Khoảng cách mẫu tới biển" type="number" value={remaining} onChange={e=>update(()=>{remaining=Number(e.target.value);})} className="w-full rounded bg-slate-800 p-2"/></label>
      <label>Tốc độ mẫu<input aria-label="Tốc độ mẫu" type="number" value={speed} onChange={e=>update(()=>{speed=Number(e.target.value);})} className="w-full rounded bg-slate-800 p-2"/></label>
      <label>Biển mẫu<select aria-label="Biển mẫu" value={code} onChange={e=>update(()=>{code=e.target.value;})} className="w-full rounded bg-slate-800 p-2"><option>P.127(50)</option><option>R.301b</option><option>P.123a</option><option>W.201a</option></select></label>
      <label>Xi-nhan mẫu<select aria-label="Xi-nhan mẫu" value={signal} onChange={e=>update(()=>{signal=e.target.value as typeof signal;})} className="w-full rounded bg-slate-800 p-2"><option value="none">Tắt</option><option value="left">Trái</option><option value="right">Phải</option></select></label>
      <label>Tình huống mẫu<select aria-label="Tình huống mẫu" value={scenario} onChange={e=>update(()=>{scenario=e.target.value;})} className="w-full rounded bg-slate-800 p-2"><option value="ready">Hợp lệ</option><option value="missing">Thiếu nguồn</option><option value="gps">GPS sai số lớn</option><option value="speed">Không có tốc độ</option><option value="stale">Vị trí nguồn cũ</option><option value="layer">Khác tầng đường</option></select></label>
      <button type="button" onClick={()=>update(()=>{})} className="min-h-11 rounded-lg bg-cyan-300 px-3 text-slate-950">Phát lại mẫu hiện tại</button>
      <button type="button" onClick={()=>journeyTerrainVoiceSource.publish({tripId:active?.tripId??'',id:'qa-terrain-'+Date.now(),kind:'pothole',expires:Date.now()+10000})} className="min-h-11 rounded-lg border border-white/20 px-3">Cảnh báo địa hình mẫu</button>
      <ol aria-label="Âm thanh tích hợp" className="max-h-32 space-y-1 overflow-auto">{audioLog.map((line,i)=><li key={i}>{line}</li>)}</ol>
      <button type="button" data-testid="radar-qa-toggle" disabled={!radarAllowed} aria-pressed={radar.enabled} onClick={()=>radar.enabled?disableRadar():setRadar(s=>({enabled:true,activationId:s.activationId+1,snapshot:null}))} className="min-h-11 rounded-lg border border-cyan-300 p-2 focus-visible:outline-2 focus-visible:outline-cyan-200">{radar.enabled?'Tắt Radar mô phỏng':'Bật Radar mô phỏng'}</button>
      <p>Radar synthetic chỉ hiển thị HUD trong QA này; Voice mô phỏng phải bật riêng. Không đổi GPS hoặc biển báo. PiP không hiện HUD do diện tích nhỏ. Tắt nguồn/kết thúc/đăng xuất hủy phiên Radar.</p>
      {radar.enabled&&radarAllowed&&<section aria-label="Radar Voice QA" className="grid gap-2 border-t border-cyan-400 p-1">
        <button type="button" aria-label="Bật Radar Voice QA" aria-pressed={voiceEnabled} onClick={()=>{if(voiceEnabled)welcome.current?.abort();setVoiceEnabled(v=>!v);}} className="min-h-11 rounded border border-cyan-300 p-2">Radar Voice QA · {voiceEnabled?'Bật':'Tắt'}</button>
        <p>Chỉ QA synthetic. DELIVERED cần COMPLETED sau STARTED. ACK thủ công không chứng minh âm thanh loa. TTL episode1s/candidate2s; pause không đóng băng hạn âm thanh. Replay tắt Voice; Reset rồi bật lại để kiểm phiên mới.</p>
        <button type="button" onClick={()=>void playWelcome()} className="min-h-11 rounded border p-2">Phát welcome WAV QA</button>
        {probe()?.controlled&&<div aria-label="Speech fixture controls" className="grid grid-cols-2 gap-1">
          <button type="button" onClick={()=>probe()?.start?.()} className="min-h-11 rounded border p-1">Speech STARTED</button>
          <button type="button" onClick={()=>probe()?.end?.()} className="min-h-11 rounded border p-1">Speech COMPLETED</button>
          <button type="button" onClick={()=>probe()?.fail?.()} className="min-h-11 rounded border p-1">Speech ERROR</button>
          <button type="button" onClick={()=>probe()?.late?.()} className="min-h-11 rounded border p-1">Late callbacks</button>
          <button type="button" onClick={()=>probe()?.finishWelcome?.()} className="min-h-11 rounded border p-1">Welcome ENDED</button>
          {probe()?.advanceClock&&<button type="button" onClick={()=>probe()?.advanceClock?.()} className="min-h-11 rounded border p-1">Clock giả lập +1 giây</button>}
          <p>FIXTURE callbacks, không phải âm thanh thật. Clock do harness kiểm soát khi có nhãn paused.</p>
        </div>}
        <ol aria-label="Radar Voice events" data-testid="radar-voice-events" className="max-h-40 overflow-auto">{voiceEvents.map((v,i)=><li key={i}>{JSON.stringify(v)}</li>)}</ol>
      </section>}
      {radar.enabled&&radarAllowed&&<div data-testid="journey-radar-controls" style={{minWidth:0,width:'100%'}}><style>{'[data-testid="journey-radar-controls"] .rq-grid,[data-testid="journey-radar-controls"] .rq-edit{grid-template-columns:minmax(0,1fr)}[data-testid="journey-radar-controls"] .rq-card{padding:8px}[data-testid="journey-radar-controls"] .rq-view svg{max-height:240px}'}</style><RadarSimulatorPanel key={radar.activationId} onSnapshot={receiveRadar} onVoiceBridge={registerAck} voiceConnected={voiceEnabled&&!replaying}/></div>}
    </div></details>
  </JourneySafetyContext.Provider>;
}
createRoot(document.getElementById('root')!).render(<Preview/>);
