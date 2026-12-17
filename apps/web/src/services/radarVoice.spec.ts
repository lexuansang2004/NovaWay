import { afterEach, describe, expect, it, vi } from 'vitest';
import { JourneyVoiceArbiter, type SpeechPort, type VoiceKind } from './journeyVoice';
import { RadarVoiceAdapter, type RadarVoiceEvent, type RadarVoiceFrame } from './radarVoice';
import { createSimulation, simulationAction, resetSimulation, replaySimulation, type Simulation } from '@/qa/radarSimulator';
import type { CandidateAcknowledgement } from './radarEncounter';
const flush = async () => { for(let i=0;i<16;i++)await Promise.resolve(); };
const runtime={protocol:'http:',hostname:'127.0.0.1',pathname:'/journey-safety.html',api:'http://127.0.0.1:5319/api',key:'fixture-here-key-not-for-live-use',navigation:'true'};
const scene=(x=20)=>simulationAction(createSimulation('static'),{type:'entity',id:'static',patch:{x}});
function setup(initial=scene(),voice=true,available=true){
  vi.useFakeTimers();vi.setSystemTime(1000000);
  let sim=initial,receipt=Date.now();const events:RadarVoiceEvent[]=[],acks:CandidateAcknowledgement[]=[];
  const plays:{kind:VoiceKind;signal:AbortSignal;start:()=>void;end:()=>void;fail:()=>void}[]=[];
  const port:SpeechPort={available:()=>available,play:(_text,kind,signal,start)=>new Promise<void>((resolve,reject)=>{
    plays.push({kind,signal,start:()=>start?.(),end:resolve,fail:()=>reject(Error('synthetic'))});signal.addEventListener('abort',()=>reject(Error('abort')),{once:true});
  })};
  const bridge={enabled:voice,record:(e:RadarVoiceEvent)=>events.push(e),acknowledge:(_run:string,ack:CandidateAcknowledgement)=>{
    acks.push(ack);push(simulationAction(sim,{type:'ack',eventId:ack.eventId,disposition:ack.disposition}));
  }};
  const source=()=>({enabled:true,activationId:1,snapshot:sim,receivedAtMs:receipt,voice:bridge,cursor:{runId:sim.encounterState.runId,nowMs:sim.nowMs,revision:sim.revision},disable:()=>{}});
  const frame:RadarVoiceFrame={source:source(),runtime:{...runtime},tripId:'trip1',safetyEnabled:true,visible:true};
  let adapter:RadarVoiceAdapter;
  const arbiter=new JourneyVoiceArbiter(port,()=>{},()=>Date.now(),e=>adapter?.observe(e));
  adapter=new RadarVoiceAdapter(arbiter,{now:()=>Date.now(),set:(f,ms)=>setTimeout(f,ms),clear:h=>clearTimeout(h as ReturnType<typeof setTimeout>)},()=>frame);
  function push(next:Simulation){if(next.nowMs!==sim.nowMs||next.encounterState.runId!==sim.encounterState.runId)receipt=Date.now();sim=next;frame.source={...frame.source!,snapshot:sim,receivedAtMs:receipt,cursor:{runId:sim.encounterState.runId,nowMs:sim.nowMs,revision:sim.revision}};adapter.update(frame);}
  const update=()=>adapter.update(frame),close=()=>{adapter.close();arbiter.close();};
  return{frame,adapter,arbiter,events,acks,plays,update,push,close,sim:()=>sim};
}
afterEach(()=>{vi.useRealTimers();});

describe('real Core candidates and completed delivery contract',()=>{
  it.each([[20,'radar-emergency'],[45,'radar-hazard']] as const)('real static scene %sm dispatches %s once without enqueue ACK',async(x,kind)=>{
    const s=setup(scene(x));s.update();await flush();expect(s.plays[0].kind).toBe(kind);expect(s.acks).toEqual([]);
    expect(s.events.filter(e=>e.channel==='radar').map(e=>e.phase)).toEqual(['ELIGIBLE','ACCEPTED','PENDING']);
    s.plays[0].start();await flush();expect(s.acks).toEqual([]);expect(s.events.at(-1)?.phase).toBe('STARTED');
    s.plays[0].end();await flush();expect(s.acks.map(a=>a.disposition)).toEqual(['delivered']);
    const e=s.sim().encounterState.encounters[0];expect((x===20?e.episode!.candidate:e.normalCandidate)!.status).toBe('DELIVERED');
    s.update();await flush();expect(s.plays).toHaveLength(1);s.close();
  });
  it('onend without onstart is REJECTED, never DELIVERED',async()=>{
    const s=setup();s.update();await flush();s.plays[0].end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);
    expect(s.events.some(e=>e.phase==='REJECTED'&&e.reason==='COMPLETION_WITHOUT_START')).toBe(true);s.close();
  });
  it('duplicate and late callbacks produce exactly one delivered acknowledgement',async()=>{
    const s=setup();s.update();await flush();s.plays[0].start();s.plays[0].start();s.plays[0].end();s.plays[0].end();await flush();s.plays[0].start();await flush();
    expect(s.events.filter(e=>e.channel==='radar'&&e.phase==='STARTED')).toHaveLength(1);expect(s.acks.filter(a=>a.disposition==='delivered')).toHaveLength(1);s.close();
  });
  it('Speech failure is rejected and cannot consume a delivered ACK',async()=>{
    const s=setup();s.update();await flush();s.plays[0].start();s.plays[0].fail();await flush();expect(s.acks.every(a=>a.disposition!=='delivered')).toBe(true);expect(s.events.some(e=>e.reason==='SPEECH_ERROR')).toBe(true);s.close();
  });
  it('audio unavailable is rejected without TTS or false delivery',async()=>{
    const s=setup(scene(),true,false);s.update();await flush();expect(s.plays).toEqual([]);expect(s.events.some(e=>e.phase==='REJECTED')).toBe(true);expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);s.close();
  });
});

describe('QA gate and current evidence',()=>{
  it.each([{pathname:'/start-trip'},{hostname:'example.com'},{protocol:'https:'},{api:'/api'},{key:'not-fixture'},{navigation:'false'}])('rejects invalid runtime %j',async patch=>{
    const s=setup();Object.assign(s.frame.runtime,patch);s.update();await flush();expect(s.plays).toHaveLength(0);expect(s.acks).toEqual([]);s.close();
  });
  it.each(['noSource','sourceOff','voiceOff','muted','hidden','noTrip','missingReceipt','mixedTick','mixedRun'] as const)('does not speak for %s',async fault=>{
    const s=setup();
    if(fault==='noSource')s.frame.source=null;
    else if(fault==='sourceOff')s.frame.source!.enabled=false;
    else if(fault==='voiceOff')s.frame.source!.voice!.enabled=false;
    else if(fault==='muted')s.frame.safetyEnabled=false;
    else if(fault==='hidden')s.frame.visible=false;
    else if(fault==='noTrip')s.frame.tripId=undefined;
    else if(fault==='missingReceipt')s.frame.source!.receivedAtMs=undefined;
    else if(fault==='mixedTick')s.frame.source!.cursor!.nowMs++;
    else s.frame.source!.cursor!.runId='foreign';
    s.update();await flush();expect(s.plays).toHaveLength(0);s.close();
  });
  it('a stale paused snapshot does not become fresh on Voice opt-in',async()=>{
    const s=setup(scene(),false);s.update();await vi.advanceTimersByTimeAsync(1500);s.frame.source!.voice!.enabled=true;s.update();await flush();expect(s.plays).toHaveLength(0);s.close();
  });
  it('source disable between enqueue and port invocation is fenced without waiting for an effect',async()=>{
    const s=setup();s.update();s.frame.source={...s.frame.source!,enabled:false};await flush();expect(s.plays).toHaveLength(0);expect(s.acks).toEqual([]);s.close();
  });
  it.each(['heading','stale','jump'] as const)('loss of actual %s evidence cancels active Emergency',async value=>{
    const s=setup();s.update();await flush();s.plays[0].start();s.push(simulationAction(s.sim(),{type:'fault',value}));await flush();
    expect(s.plays[0].signal.aborted).toBe(true);s.plays[0].end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);s.close();
  });
  it('missing dynamic velocity remains UNKNOWN and cannot speak Emergency',async()=>{
    let sim=createSimulation('dynamic');sim=simulationAction(sim,{type:'entity',id:'dynamic',patch:{x:20,missingVelocity:true}});
    const s=setup(sim);s.update();await flush();expect(s.plays.every(p=>p.kind!=='radar-emergency')).toBe(true);expect(s.sim().collision.tracks[0].ttc.status).toBe('UNKNOWN');s.close();
  });
  it.each(['radar','collision','encounter','encounterState'] as const)('malformed missing %s output fails closed instead of crashing',async field=>{
    const s=setup();s.frame.source!.snapshot={...s.frame.source!.snapshot!,[field]:undefined};
    expect(()=>s.update()).not.toThrow();await flush();expect(s.plays).toHaveLength(0);s.close();
  });
  it('multiple real Emergency candidates use one lane and one delivery per identity',async()=>{
    const s=setup();s.update();await flush();
    s.push(simulationAction(s.sim(),{type:'add',entityType:'STATIC_OBSTACLE'}));
    s.push(simulationAction(s.sim(),{type:'entity',id:'added-1',patch:{x:25}}));
    s.update();await flush();expect(s.plays).toHaveLength(1);
    s.plays[0].start();s.plays[0].end();await flush();expect(s.plays).toHaveLength(2);
    s.plays[1].start();s.plays[1].end();await flush();
    expect(new Set(s.acks.filter(a=>a.disposition==='delivered').map(a=>a.eventId)).size).toBe(2);
    s.update();await flush();expect(s.plays).toHaveLength(2);s.close();
  });
  it('Traffic Sign geometry never enters the Radar audio lane',async()=>{
    let sim=simulationAction(createSimulation(),{type:'remove',id:'hazard'});
    sim=simulationAction(sim,{type:'add',entityType:'TRAFFIC_SIGN'});
    sim=simulationAction(sim,{type:'entity',id:'added-1',patch:{x:20}});
    const s=setup(sim);s.update();await flush();expect(s.plays).toEqual([]);expect(s.acks).toEqual([]);s.close();
  });
});

describe('expiry, identity and exclusive audio',()=>{
  it.each([999,1000,1001])('episode wall deadline at %sms, candidate is still within2s',async ms=>{
    const s=setup();s.update();await flush();s.plays[0].start();await vi.advanceTimersByTimeAsync(ms);
    expect(s.plays[0].signal.aborted).toBe(ms>=1000);if(ms>=1000){s.plays[0].end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);expect(s.events.some(e=>e.phase==='EXPIRED')).toBe(true);}s.close();
  });
  it('continuous confirmation does not extend the fixed candidate wall TTL',async()=>{
    const s=setup();s.update();await flush();s.plays[0].start();
    for(let i=0;i<19;i++){await vi.advanceTimersByTimeAsync(100);s.push(simulationAction(s.sim(),{type:'step',ms:100}));}
    expect(s.plays[0].signal.aborted).toBe(false);await vi.advanceTimersByTimeAsync(100);expect(s.plays[0].signal.aborted).toBe(true);
    s.plays[0].end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);s.close();
  });
  it('unchanged snapshot updates cannot renew paused speech validity',async()=>{
    const s=setup();s.update();await flush();for(let i=0;i<5;i++){await vi.advanceTimersByTimeAsync(200);s.update();}expect(s.plays[0].signal.aborted).toBe(true);s.close();
  });
  it('Emergency preempts Terrain without waiting for a Hazard cooldown',async()=>{
    const s=setup(scene(45));s.arbiter.submit({key:'terrain',kind:'terrain',text:'terrain',expires:Date.now()+15000,valid:()=>true});await flush();s.update();await flush();expect(s.plays).toHaveLength(1);
    s.push(simulationAction(s.sim(),{type:'entity',id:'static',patch:{x:20}}));await flush();expect(s.plays[0].signal.aborted).toBe(true);expect(s.plays.at(-1)?.kind).toBe('radar-emergency');s.close();
  });
  it('resolved/unknown Emergency cannot finish from its old callback',async()=>{
    const s=setup();s.update();await flush();s.plays[0].start();s.push(simulationAction(s.sim(),{type:'entity',id:'static',patch:{x:300}}));await flush();
    expect(s.plays[0].signal.aborted).toBe(true);s.plays[0].end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);s.close();
  });
  it('reset/replay cannot deliver an old episode or create duplicate speech',async()=>{
    const s=setup();s.update();await flush();const old=s.plays[0];s.push(resetSimulation(s.sim()));old.start();old.end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);
    s.push(simulationAction(s.sim(),{type:'entity',id:'static',patch:{x:20}}));await flush();const n=s.plays.length;s.push(replaySimulation(s.sim()));await flush();expect(s.plays).toHaveLength(n);s.close();
  });
  it('trip changes require a fresh QA activation before any new dispatch',async()=>{
    const s=setup();s.update();await flush();const old=s.plays[0];s.frame.tripId='trip2';s.update();await flush();old.start();old.end();await flush();expect(s.plays).toHaveLength(1);expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);
    s.frame.source!.activationId++;s.update();await flush();expect(s.plays).toHaveLength(2);s.close();
  });
  it.each(['muted','sourceOff','voiceOff','hidden','ended','closed'] as const)('%s cancels pending/active and rejects all later callbacks',async state=>{
    const s=setup();s.update();await flush();s.plays[0].start();
    if(state==='muted')s.frame.safetyEnabled=false;
    if(state==='sourceOff')s.frame.source!.enabled=false;
    if(state==='voiceOff')s.frame.source!.voice!.enabled=false;
    if(state==='hidden')s.frame.visible=false;
    if(state==='ended')s.frame.tripId=undefined;
    if(state==='closed')s.adapter.close();else s.update();
    expect(s.plays[0].signal.aborted).toBe(true);s.plays[0].start();s.plays[0].end();await flush();expect(s.acks.some(a=>a.disposition==='delivered')).toBe(false);s.close();
  });
  it('welcome blocks Emergency; completion before1s releases one lane, expiry does not revive',async()=>{
    const s=setup();s.update();await flush();const release=s.adapter.holdWelcome()!;expect(s.plays[0].signal.aborted).toBe(true);release();s.close();
    const pending=setup();pending.update();const hold=pending.arbiter.holdExternalAudio();await flush();expect(pending.plays).toHaveLength(0);await vi.advanceTimersByTimeAsync(1000);hold();await flush();expect(pending.plays).toHaveLength(0);pending.close();
  });
});
