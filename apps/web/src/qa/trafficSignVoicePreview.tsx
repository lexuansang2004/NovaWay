import { useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../index.css';
import { JourneyVoiceArbiter, localSpeechPort, localVietnameseVoice, type SpeechPort } from '../services/journeyVoice';
import { TrafficSignVoiceAlert, type SignDecision, type TrafficSignPayload, type SignVoiceEvent } from '../services/trafficSignVoice';
import { trafficSignDictionary } from '../services/trafficSignDictionary';

const button='min-h-11 rounded-xl border border-cyan-300/30 bg-slate-900 px-3 py-2 text-sm text-cyan-100 hover:bg-cyan-300/10 focus-visible:outline-2 focus-visible:outline-cyan-200 aria-pressed:border-cyan-200 aria-pressed:bg-cyan-300/20';
const expectedText=[null,'','Bắt buộc rẽ phải phía trước.','Cảnh báo! Phía trước cấm rẽ trái, tắt xi-nhan.','Chú ý, tốc độ tối đa năm mươi ki-lô-mét trên giờ. Cảnh báo, khúc cua nguy hiểm sang trái, giảm tốc độ.',''];
interface Row {id:number;caseNo:number;decision:SignDecision;payload:TrafficSignPayload;started:boolean;ended:boolean;failed:boolean;correct:boolean}
function identify(p:TrafficSignPayload){
  const codes=[...new Set(p.signs)].sort().join(',');
  if(p.speed===35&&p.turn_signal==='none'&&codes==='R.301b,W.205a'&&p.mode==='standard')return 1;
  if(p.speed===35&&p.turn_signal==='none'&&['R.301b','R.301b,W.205a'].includes(codes)&&p.mode==='beginner')return 2;
  if(p.speed===25&&p.turn_signal==='left'&&codes==='P.123a'&&p.mode==='standard')return 3;
  if(p.speed===70&&p.turn_signal==='none'&&codes==='I.407,P.127(50),W.201a'&&p.mode==='standard')return 4;
  if(p.speed===70&&p.turn_signal==='none'&&codes==='P.127(50)'&&p.mode==='standard')return 5;
  return 0;
}
export function TrafficSignVoicePreview(){
  const [codes,setCodes]=useState('R.301b\nW.205a'),[speed,setSpeed]=useState(35),[mode,setMode]=useState<'standard'|'beginner'>('standard'),[signal,setSignal]=useState<TrafficSignPayload['turn_signal']>('none');
  const [enabled,setEnabled]=useState(true),enabledRef=useRef(enabled);enabledRef.current=enabled;
  const [version,setVersion]=useState(0),[voice,setVoice]=useState('Đang tìm giọng Việt cục bộ…'),[audioStatus,setAudioStatus]=useState('ready');
  const [rows,setRows]=useState<Row[]>([]),[logs,setLogs]=useState<string[]>([]),[counts,setCounts]=useState({calls:0,starts:0,ends:0,errors:0}),countsRef=useRef(counts);
  const [clock,setClock]=useState(Date.now()),[orderError,setOrderError]=useState(false);
  const controller=useRef<TrafficSignVoiceAlert|null>(null),arbiter=useRef<JourneyVoiceArbiter|null>(null),submitted=useRef<TrafficSignPayload>({signs:[],speed:35,turn_signal:'none',mode:'standard'});
  useEffect(()=>{const timer=setInterval(()=>setClock(Date.now()),250);return()=>clearInterval(timer);},[]);
  useEffect(()=>{
    let disposed=false,nextCase=1;const synth=window.speechSynthesis;
    const base:SpeechPort=synth?localSpeechPort(synth):{available:()=>false,play:()=>Promise.reject(Error('Unsupported'))};
    const bump=(key:keyof typeof counts)=>{if(disposed)return;countsRef.current={...countsRef.current,[key]:countsRef.current[key]+1};setCounts({...countsRef.current});};
    const updateVoice=()=>setVoice(synth?(localVietnameseVoice(synth)?.name??'Không có giọng Việt cục bộ; chưa thể nghiệm thu âm thanh.'):'Trình duyệt không hỗ trợ giọng nói.');updateVoice();synth?.addEventListener('voiceschanged',updateVoice);
    const port:SpeechPort={available:()=>enabledRef.current&&base.available(),play:async(text,kind,abort,onStart)=>{
      bump('calls');try{await base.play(text,kind,abort,()=>{bump('starts');onStart?.();});bump('ends');}catch(e){if(!abort.aborted)bump('errors');throw e;}
    }};
    const lane=new JourneyVoiceArbiter(port,status=>{if(!disposed)setAudioStatus(status);});arbiter.current=lane;
    const emit=(event:SignVoiceEvent)=>{
      if(disposed)return;
      if(event.type==='DECISION'){
        const p=structuredClone(submitted.current),caseNo=identify(p),inOrder=caseNo===nextCase;
        if(caseNo){if(inOrder)nextCase++;else setOrderError(true);}
        const correct=!!caseNo&&inOrder&&(event.decision.text??'')===expectedText[caseNo]&&event.decision.status===(caseNo===1?'IGNORED / SILENT':caseNo===5?'COOLDOWN_SKIPPED':'READY');
        setRows(r=>[...r.slice(-19),{id:event.id,caseNo,decision:event.decision,payload:p,started:false,ended:false,failed:false,correct}]);
      }else setRows(r=>r.map(row=>row.id!==event.id?row:{...row,started:row.started||event.type==='AUDIO_STARTED',ended:row.ended||event.type==='AUDIO_ENDED',failed:row.failed||['AUDIO_ERROR','AUDIO_UNAVAILABLE','AUDIO_DISCARDED'].includes(event.type)}));
      setLogs(log=>[...log.slice(-29),`${new Date().toLocaleTimeString('vi-VN')} · #${event.id} [${event.type==='DECISION'?event.decision.status:event.type}]${event.decision.text?' '+event.decision.text:''}`]);
    };
    const feature=new TrafficSignVoiceAlert(lane,emit);controller.current=feature;
    const hidden=()=>{if(document.hidden){lane.cancel('sign-urgent');lane.cancel('sign');}};document.addEventListener('visibilitychange',hidden);
    return()=>{disposed=true;feature.close();lane.close();synth?.removeEventListener('voiceschanged',updateVoice);document.removeEventListener('visibilitychange',hidden);if(controller.current===feature)controller.current=null;};
  },[version]);
  const stateFor=(n:number)=>{const row=rows.find(r=>r.caseNo===n);if(!row)return 'NOT_RUN';if(!row.correct||row.failed)return 'FAIL';if(n===1||n===5)return 'PASS';return row.started&&row.ended?'PASS':'PENDING_AUDIO';};
  const allPassed=!orderError&&counts.calls===3&&counts.starts===3&&counts.ends===3&&counts.errors===0&&[1,2,3,4,5].every(n=>stateFor(n)==='PASS');
  const latest=rows.at(-1),remaining=Math.ceil((controller.current?.filter.remaining('P.127(50)',clock)??0)/1000);
  function trigger(){submitted.current={signs:codes.split(/[\s,;]+/).filter(Boolean),speed,turn_signal:signal,mode};controller.current?.process(submitted.current);}
  function reset(){controller.current?.close();arbiter.current?.close();setRows([]);setLogs([]);setOrderError(false);countsRef.current={calls:0,starts:0,ends:0,errors:0};setCounts({...countsRef.current});setVersion(v=>v+1);}
  return <main className="min-h-dvh bg-slate-950 p-4 text-slate-100 sm:p-6">
    <header className="mx-auto mb-4 max-w-6xl"><div className="flex items-center justify-between gap-4"><div><p className="text-xs font-semibold tracking-widest text-cyan-200">NOVAWAY · VOICE TRAFFIC SIGN ALERT</p><h1 className="mt-1 text-2xl font-bold">Kiểm cảnh báo biển báo bằng giọng nói</h1></div><button type="button" className={button+' shrink-0'} onClick={reset}>Bắt đầu lượt kiểm mới</button></div><p role="note" className="mt-2 text-sm text-amber-100">Giả lập đầu vào biển — dùng TTS cục bộ thật. Không phải camera nhận biển hoặc nghiệm thu lái xe ngoài đường.</p></header>
    <div className="mx-auto grid max-w-6xl gap-4 lg:grid-cols-[390px_minmax(0,1fr)]">
      <section aria-label="Điều khiển giả lập" className="space-y-2 rounded-3xl border border-cyan-300/25 bg-slate-900 p-4">
        <label className="block text-sm font-semibold" htmlFor="signs">Biển nhận diện · mỗi mã một dòng</label><textarea id="signs" aria-label="Chọn biển báo" value={codes} onChange={e=>setCodes(e.target.value)} rows={3} className="w-full resize-none rounded-xl border border-white/20 bg-slate-950 p-2 font-mono text-sm"/>
        <div aria-label="Chọn nhanh biển" className="flex flex-wrap gap-2">{[['R.301b\nW.205a','R.301b + W.205a'],['P.123a','P.123a'],['P.127(50)\nW.201a\nI.407','Ba biển tốc độ/cua'],['P.127(50)','Chỉ P.127(50)']].map(([value,label])=><button key={label} type="button" className={button} onClick={()=>setCodes(value)}>{label}</button>)}</div>
        <label htmlFor="speed" className="block text-sm font-semibold">Tốc độ: <output aria-label="Tốc độ hiện tại">{speed} km/h</output></label><input id="speed" aria-label="Tốc độ xe" type="range" min="0" max="150" value={speed} onChange={e=>setSpeed(Number(e.target.value))} className="w-full accent-cyan-300"/>
        <div className="grid grid-cols-2 gap-2"><fieldset><legend className="mb-2 text-sm">Xi-nhan</legend><div className="flex gap-1">{[['none','Tắt xi-nhan','Tắt'],['left','Xi-nhan trái','Trái'],['right','Xi-nhan phải','Phải']].map(([v,label,text])=><button type="button" key={v} aria-label={label} aria-pressed={signal===v} onClick={()=>setSignal(v as TrafficSignPayload['turn_signal'])} className={button+' px-2'}>{text}</button>)}</div></fieldset>
        <fieldset><legend className="mb-2 text-sm">Chế độ</legend><div className="flex gap-1"><button type="button" aria-pressed={mode==='standard'} onClick={()=>setMode('standard')} className={button+' px-2'}>Standard</button><button type="button" aria-pressed={mode==='beginner'} onClick={()=>setMode('beginner')} className={button+' px-2'}>Beginner</button></div></fieldset></div>
        <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={enabled} onChange={e=>{setEnabled(e.target.checked);enabledRef.current=e.target.checked;if(!e.target.checked){arbiter.current?.cancel('sign-urgent');arbiter.current?.cancel('sign');}}} className="size-5 accent-cyan-300"/>Bật giọng cảnh báo</label>
        <button type="button" onClick={trigger} className="min-h-12 w-full rounded-xl bg-cyan-300 px-4 py-3 font-bold text-slate-950 focus-visible:outline-2 focus-visible:outline-white">Kích hoạt biển báo</button>
      </section>
      <section aria-label="Kết quả và log TTS" className="space-y-3">
        <div className="rounded-2xl border border-white/15 bg-slate-900 p-4"><p aria-label="Giọng nói cục bộ" className="text-sm text-cyan-100">{voice}</p><p aria-label="Trạng thái âm thanh" className="mt-1 text-sm">Âm thanh: {audioStatus}</p><p aria-label="Bộ đếm âm thanh" className="mt-2 text-sm text-slate-300">TTS calls: {counts.calls} · starts: {counts.starts} · ends: {counts.ends} · errors: {counts.errors}</p><p className="mt-1 text-sm">P.127(50) · cooldown còn <strong data-testid="cooldown-seconds">{remaining}</strong> giây</p></div>
        <div role="status" aria-label="Kết quả kích hoạt" className="min-h-28 rounded-2xl border border-cyan-300/30 bg-slate-900 p-4"><p className="font-bold text-cyan-200">{latest?'['+latest.decision.status+']':'Sẵn sàng kiểm thử'}</p><p data-testid="spoken-text" className="mt-2 text-base leading-relaxed">{latest?.decision.text??'Không có câu đọc TTS.'}</p></div>
        <div aria-label="Nghiệm thu năm tình huống" className="rounded-2xl border border-white/15 bg-slate-900 p-4"><p className="font-bold" data-testid="campaign-result">{allPassed?'5/5 PASS — cùng một lượt liên tục':orderError?'Sai thứ tự — bắt đầu lượt kiểm mới':'Lượt kiểm liên tục · '+[1,2,3,4,5].filter(n=>stateFor(n)==='PASS').length+'/5 PASS'}</p><div className="mt-3 flex flex-wrap gap-2">{[1,2,3,4,5].map(n=><span key={n} data-testid={'case-result-'+n} className={'rounded-lg border px-3 py-2 text-xs '+(stateFor(n)==='PASS'?'border-emerald-300/40 text-emerald-200':'border-white/15 text-slate-300')}>TC{n} · {stateFor(n)}</span>)}</div><p className="mt-2 text-xs text-slate-400">Ca có giọng chỉ PASS sau onstart và onend. Silent/cooldown không gọi TTS.</p></div>
        <div className="rounded-2xl border border-white/15 bg-slate-900 p-4"><h2 className="text-sm font-semibold">Log sự kiện</h2><ol aria-label="Log TTS" className="mt-2 max-h-32 space-y-2 overflow-auto text-xs leading-relaxed text-slate-300">{logs.map((line,i)=><li key={i}>{line}</li>)}</ol></div>
      </section>
    </div><details className="mx-auto mt-4 max-w-6xl rounded-2xl border border-white/15 p-4 text-sm"><summary className="cursor-pointer text-cyan-200">Từ điển tường minh · {trafficSignDictionary.length} mã và biến thể</summary><p className="mt-3 text-slate-400">Ưu tiên và cooldown là chính sách NovaWay. Các mã chưa có trong từ điển giữ im lặng. Nguồn ý nghĩa: QCVN41:2024/BGTVT.</p><ul className="mt-3 grid gap-2 sm:grid-cols-2">{trafficSignDictionary.map(d=><li key={d.code}>{d.code} · {d.text}</li>)}</ul></details>
  </main>;
}
createRoot(document.getElementById('root')!).render(<TrafficSignVoicePreview/>);
