import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { JourneyRadarHud, journeyRadarView, radarQaAllowed, type JourneyRadarSource, type RadarQaRuntime } from './JourneyRadarHud';
import { createSimulation, resetSimulation, replaySimulation, simulationAction, type Simulation } from '@/qa/radarSimulator';
import * as radarCore from '@/services/forwardRadar';
import * as collisionCore from '@/services/radarCollisionRisk';
import * as encounterCore from '@/services/radarEncounter';

const source = (s: Simulation): JourneyRadarSource => ({ enabled: true, activationId: 1, snapshot: s,
  cursor: { runId: s.encounterState.runId, nowMs: s.nowMs, revision: s.revision }, disable: () => {} });
const step = (s: Simulation) => simulationAction(s, { type: 'step', ms: 100 });
const staticAt = (x: number) => simulationAction(createSimulation('static'), { type: 'entity', id: 'static', patch: { x } });
const runtime: RadarQaRuntime = { protocol: 'http:', hostname: '127.0.0.1', pathname: '/journey-safety.html', api: 'http://127.0.0.1:5319/api', key: 'fixture-here-key-not-for-live-use', navigation: 'true' };

describe('QA source gate requires entry, origin, fixture environment and explicit context', () => {
  it('accepts reviewed QA only; default/live source is unavailable', () => {
    expect(radarQaAllowed(runtime)).toBe(true);expect(radarQaAllowed({...runtime,hostname:'localhost'})).toBe(true);
    expect(journeyRadarView(null)).toMatchObject({status:'UNAVAILABLE',reason:'RADAR_SOURCE_UNAVAILABLE',ttcS:null,distanceM:null});
  });
  it.each([{pathname:'/start-trip'},{pathname:'/journey-safety.html/'},{pathname:'/road-safety-preview.html'},{hostname:'example.com'},
    {hostname:'127.0.0.1.example.com'},{protocol:'https:'},{api:'/api'},{api:'http://localhost:5319/api'},{key:'real-key'},{navigation:'false'},{navigation:undefined}])('rejects wrong gate %j', patch => {
    expect(radarQaAllowed({...runtime,...patch})).toBe(false);
  });
  it('disabled source discards an otherwise valid Emergency snapshot',()=>{
    const s={...source(staticAt(20)),enabled:false};expect(journeyRadarView(s).level).toBe('UNAVAILABLE');expect(journeyRadarView(s).entityId).toBeNull();
  });
  it('missing snapshot/cursor never invents values',()=>{
    for(const s of [{...source(createSimulation()),snapshot:null},{...source(createSimulation()),cursor:null}]){
      expect(journeyRadarView(s)).toMatchObject({status:'UNAVAILABLE',distanceM:null,ttcS:null,speedKmh:null});
    }
  });
});

describe('presentation projection uses real RDR04 Core/Encounter state',()=>{
  it('shows admitted Visual, actual configuration and no fabricated TTC for road hazard',()=>{
    const s=step(createSimulation()),v=journeyRadarView(source(s));
    expect(v).toMatchObject({status:'AVAILABLE',level:'VISUAL',speedKmh:35,headingDeg:90,fov:30,rangeM:1000,visualM:100,voiceM:50,entityType:'ROAD_HAZARD',ttcS:null});
    expect(v.distanceM).toBe(s.radar.entities[0].geographicDistanceM);expect(v.nowMs).toBe(s.nowMs);
  });
  it('shows Voice eligibility without claiming a spoken event',()=>{
    const s=staticAt(45),v=journeyRadarView(source(s));expect(v.level).toBe('VOICE ELIGIBLE');
    expect(v.ttcS).toBe(s.collision.tracks[0].ttc.seconds);expect(v.candidate).toBe('ELIGIBLE');
  });
  it('same-tick confirmed Emergency and episode come from actual Collision and Encounter',()=>{
    const s=staticAt(20),v=journeyRadarView(source(s));expect(v).toMatchObject({level:'EMERGENCY',quality:'CONFIRMED · synthetic',episode:'ACTIVE · confirmed'});
    expect(v.ttcS).toBe(s.collision.tracks[0].ttc.seconds);expect(s.encounterState.encounters[0].episode?.startedAtMs).toBe(v.nowMs);
  });
  it.each(['heading','stale','jitter','jump'] as const)('quality fault %s cannot present retained Emergency as confirmed',value=>{
    const s=simulationAction(staticAt(20),{type:'fault',value}),v=journeyRadarView(source(s));
    expect(v.status).toBe('DEGRADED');expect(v.level).not.toBe('EMERGENCY');expect(v.distanceM).toBeNull();expect(v.ttcS).toBeNull();
  });
  it('unknown TTC remains null even for a confirmed ordinary hazard',()=>{
    const s=simulationAction(createSimulation('dynamic'),{type:'entity',id:'dynamic',patch:{missingVelocity:true}});
    const v=journeyRadarView(source(s));expect(v.ttcS).toBeNull();expect(v.level).not.toBe('EMERGENCY');
  });
  it('missing entity is not displayed as current confirmed Emergency',()=>{
    const s=simulationAction(staticAt(20),{type:'entity',id:'static',patch:{present:false}}),v=journeyRadarView(source(s));
    expect(v.level).not.toBe('EMERGENCY');expect(v.distanceM).toBeNull();expect(v.ttcS).toBeNull();
  });
  it('empty valid scene displays SAFE with no made-up entity or zero TTC',()=>{
    let s=createSimulation('static');s=simulationAction(s,{type:'remove',id:'static'});
    const v=journeyRadarView(source(s));expect(v.entityId).toBeNull();expect(v.ttcS).toBeNull();expect(v.detected).toBe(0);
  });
  it('reset replaces old Emergency with current scenario and replay is identical',()=>{
    const old=staticAt(20),s=resetSimulation(old,'urban'),v=journeyRadarView(source(s));
    expect(v.level).not.toBe('EMERGENCY');expect(v.nowMs).toBe(100000);expect(journeyRadarView(source(replaySimulation(s)))).toEqual(v);
  });
  it('simulated delivered ACK is displayed as evidence, without dispatching audio',()=>{
    let s=staticAt(20);const id=s.encounterState.encounters[0].episode!.candidate.id;
    s=simulationAction(s,{type:'ack',eventId:id,disposition:'delivered'});const v=journeyRadarView(source(s));
    expect(v.candidate).toBe('DELIVERED');expect(s.encounter.alertCandidates).toEqual([]);
    expect(renderToStaticMarkup(<JourneyRadarHud model={v}/>)).toContain('ACK chỉ mô phỏng; không có âm thanh');
  });
  it.each(['cursorTime','cursorRevision','cursorRun','radarTime','collisionTime','encounterTime','nextRun'] as const)('rejects stale/mixed %s rather than displaying an old Emergency',field=>{
    const a=source(structuredClone(staticAt(20))),s=a.snapshot!;
    if(field==='cursorTime')a.cursor!.nowMs++;
    if(field==='cursorRevision')a.cursor!.revision++;
    if(field==='cursorRun')a.cursor!.runId='other';
    if(field==='radarTime')s.radar.evaluatedAtMs!--;
    if(field==='collisionTime')s.collision.evaluatedAtMs!--;
    if(field==='encounterTime')s.encounterState={...s.encounterState,lastNowMs:s.nowMs-1};
    if(field==='nextRun')s.encounter.nextState={...s.encounterState,runId:'other'};
    expect(journeyRadarView(a)).toMatchObject({status:'UNAVAILABLE',reason:'STALE_OR_MIXED_SNAPSHOT',entityId:null,ttcS:null,distanceM:null});
  });
  it('presentation renders synthetic text, UNKNOWN, readable state and no live announcements',()=>{
    const v=journeyRadarView(null),html=renderToStaticMarkup(<JourneyRadarHud model={v}/>);
    expect(html).toContain('RADAR QA · MÔ PHỎNG');expect(html).toContain('UNKNOWN');expect(html).toContain('aria-live="off"');
    expect(html).not.toContain('0 s');expect(html).not.toContain('autofocus');
    expect(html).toContain('Chi tiết Radar QA');
  });
  it('Mini is concise without debug table or full metrics, presentation status preserved',()=>{
    const v=journeyRadarView(source(staticAt(20))),html=renderToStaticMarkup(<JourneyRadarHud model={v} compact/>);
    expect(html).toContain('data-compact="true"');expect(html).toContain('EMERGENCY');expect(html).not.toContain('<details>');expect(html).not.toContain('<table');
  });
  it('no mutation, wall clock, network, Core computation or audio work in projection/render',()=>{
    const s=source(staticAt(20)),before=structuredClone(s.snapshot),now=vi.spyOn(Date,'now').mockImplementation(()=>{throw Error('wall clock');});
    const fetch=vi.spyOn(globalThis,'fetch').mockImplementation(()=>{throw Error('network');});
    try {const v=journeyRadarView(s);renderToStaticMarkup(<JourneyRadarHud model={v}/>);expect(s.snapshot).toEqual(before);expect(fetch).not.toHaveBeenCalled();}finally{now.mockRestore();fetch.mockRestore();}
  });
  it('HUD projection and repeated render never evaluate any Core again',()=>{
    const s=source(staticAt(20)),r=vi.spyOn(radarCore,'evaluateForwardRadar'),c=vi.spyOn(collisionCore,'evaluateCollisionRisk'),e=vi.spyOn(encounterCore,'transitionRadarEncounters');
    try{for(let i=0;i<5;i++)renderToStaticMarkup(<JourneyRadarHud model={journeyRadarView(s)}/>);
      expect(r).not.toHaveBeenCalled();expect(c).not.toHaveBeenCalled();expect(e).not.toHaveBeenCalled();
    }finally{r.mockRestore();c.mockRestore();e.mockRestore();}
  });
});
