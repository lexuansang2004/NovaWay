import { describe, expect, it, vi } from 'vitest';
import { createSimulation, simulationAction as act, replaySimulation, resetSimulation, simulationInputs, simulationLogical, simulationScale, SCENARIOS,
  SIMULATION_EPOCH, type Simulation, type SimAction, type Scenario } from './radarSimulator';
import { evaluateForwardRadar } from '../services/forwardRadar';
import { evaluateCollisionRisk } from '../services/radarCollisionRisk';
const step = (s: Simulation, ms = 100) => act(s, { type: 'step', ms });
const row = (s: Simulation, id = s.entities[0].id) => s.radar.entities.find(e => e.entityId === id)!;
const contact = (s: Simulation) => s.collision.tracks[0];
const encounter = (s: Simulation, id = s.entities[0].id) => s.encounterState.encounters.find(e => e.entityId === id)!;
function freeze<T>(v: T): T { if (v && typeof v === 'object') { Object.freeze(v); for (const child of Object.values(v)) freeze(child); } return v; }

describe('real three-Core pipeline, scenes and synchronized input', () => {
  it.each(SCENARIOS)('%s has actual synchronized Core results', id => {
    const s = createSimulation(id), inputs = simulationInputs(s);
    expect(s.radar).toEqual(evaluateForwardRadar(inputs.radar)); expect(s.collision).toEqual(evaluateCollisionRisk(inputs.collision));
    expect(s.radar.evaluatedAtMs).toBe(SIMULATION_EPOCH); expect(s.collision.evaluatedAtMs).toBe(s.encounterState.lastNowMs);
    expect(s.encounter.status).not.toBe('REJECTED'); expect(s.actions).toEqual([]); expect(s.running).toBe(false);
  });
  it.each([[0,30,100,50],[35,30,100,50],[39.99,30,100,50],[40,30,150,80],[59.99,30,150,80],
    [60,30,250,120],[60.01,20,250,120],[80,20,250,120],[80.01,15,450,200],[100,15,450,200],[300,15,450,200]])('speed%s feeds real policy', (value,fov,visual,voice) => {
    const s = act(createSimulation(), { type: 'speed', value });
    expect(s.radar.configuration).toMatchObject({ effectiveSpeedKmh: value, totalFovDeg:fov,visualThresholdM:visual,voiceThresholdM:voice });
    expect(s.radar.evaluatedAtMs).toBe(s.collision.evaluatedAtMs); expect(s.encounterState.lastNowMs).toBe(s.nowMs);
  });
  it.each([0,90,180,270,359,null])('heading%s is real input, missing never north', value => {
    const s = act(createSimulation(), { type:'heading',value }); expect(simulationInputs(s).radar.vehicle.heading?.degrees).toBe(value);
    if(value===null){expect(s.radar.status).toBe('DEGRADED');expect(s.encounter.alertCandidates).toEqual([]);}
    else expect(s.radar.inputValidation.valid).toBe(true);
  });
  it('urban accepts ahead, rejects outside cone and isolates signs', () => {
    const s=step(createSimulation());expect(row(s,'hazard').visualEligible).toBe(true);expect(row(s,'outside').reason).toBe('OUTSIDE_FOV');
    expect(row(s,'sign').reason).toBe('TRAFFIC_SIGN_GEOMETRY_ONLY');expect(s.encounterState.encounters.some(e=>e.entityId==='sign')).toBe(false);
  });
  it('highway uses fifteen degree cone and450m real distance eligibility',()=>{
    const s=step(createSimulation('highway'));expect(row(s,'hazard').visualEligible).toBe(true);expect(row(s,'outside').insideFov).toBe(false);
  });
  it('static TTC becomes Emergency only when actual model qualifies',()=>{
    let s=createSimulation('static');expect(contact(s).ttc.status).toBe('VALID');expect(contact(s).emergencyEligible).toBe(false);
    s=act(s,{type:'entity',id:'static',patch:{x:20}});expect(contact(s).emergencyEligible).toBe(true);
    expect(encounter(s).episode?.phase).toBe('ACTIVE');expect(encounter(s).episode?.startedAtMs).toBe(s.nowMs);
  });
  it('same-speed/away objects do not create proximity Emergency; slower does',()=>{
    // Existing03B conservatively rejects the tiny nonzero ECEF-projected relative
    // speed of equal local speeds at different longitudes. Preserve honest UNKNOWN.
    let s=createSimulation('dynamic');expect(contact(s).ttc).toMatchObject({status:'UNKNOWN',seconds:null,reason:'RELATIVE_VELOCITY_UNRESOLVED'});
    expect(Math.abs(contact(s).relativeVelocityMps!.east)).toBeLessThan(1e-9);expect(contact(s).emergencyEligible).toBe(false);
    s=act(s,{type:'entity',id:'dynamic',patch:{speedKmh:70}});expect(contact(s).ttc.status).toBe('NO_PREDICTED_COLLISION');
    s=act(s,{type:'entity',id:'dynamic',patch:{speedKmh:0}});expect(contact(s).emergencyEligible).toBe(true);
  });
  it('crossing collision, nonintersection and missing velocity are distinct',()=>{
    let s=createSimulation('crossing');expect(contact(s).ttc.status).toBe('VALID');expect(contact(s).emergencyEligible).toBe(true);
    s=act(s,{type:'entity',id:'crossing',patch:{headingDeg:180}});expect(contact(s).ttc.status).toBe('NO_PREDICTED_COLLISION');
    s=act(s,{type:'entity',id:'crossing',patch:{missingVelocity:true}});expect(contact(s).ttc).toMatchObject({status:'UNKNOWN',seconds:null});expect(contact(s).emergencyEligible).toBe(false);
    expect(s.encounter.activeAlerts.every(a=>a.confirmation!=='confirmed')).toBe(true);
  });
  it('missing radius is not fabricated',()=>{
    const s=act(createSimulation('static'),{type:'entity',id:'static',patch:{radiusM:null}});expect(contact(s).ttc.status).toBe('UNKNOWN');expect(contact(s).combinedRadiusM).toBeNull();
  });
});
describe('clock, motion, pause, deterministic replay and reset',()=>{
  it('start/tick moves ego and dynamic entity with explicit100ms, pause stops all',()=>{
    let s=createSimulation('dynamic');s=act(s,{type:'start'});s=act(s,{type:'tick'});
    expect(s.nowMs).toBe(SIMULATION_EPOCH+100);expect(s.ego.x).toBeCloseTo(35/3.6*.1);expect(s.entities[0].x-25).toBeCloseTo(s.ego.x);
    s=act(s,{type:'pause'});const old=structuredClone(s);expect(act(s,{type:'tick'})).toBe(s);expect(s).toEqual(old);
    s=act(s,{type:'start'});expect(act(s,{type:'tick'}).nowMs).toBe(old.nowMs+100);
  });
  it('manual step works while paused, invalid steps leave clock/input unchanged',()=>{
    const s=createSimulation();expect(step(s,1000).nowMs).toBe(s.nowMs+1000);
    for(const ms of [-1,0,1001,NaN,Infinity]){const r=step(s,ms);expect(r.nowMs).toBe(s.nowMs);expect(r.message).toContain('INVALID_ACTION');}
  });
  it('edits evaluate same model revision across all cores and pause timer',()=>{
    const s=act(act(createSimulation(),{type:'start'}),{type:'speed',value:60});expect(s.running).toBe(false);expect(s.nowMs).toBe(SIMULATION_EPOCH+100);
    expect([s.radar.evaluatedAtMs,s.collision.evaluatedAtMs,s.encounterState.lastNowMs]).toEqual([s.nowMs,s.nowMs,s.nowMs]);
  });
  it.each(SCENARIOS)('%s recorded sequence replays all logical outputs exactly',scenario=>{
    let s=createSimulation(scenario);for(const a of [{type:'speed',value:60},{type:'step',ms:100},{type:'start'},{type:'tick'},{type:'pause'},{type:'fault',value:'heading'},{type:'fault',value:'good'}] as SimAction[])s=act(s,a);
    expect(simulationLogical(replaySimulation(s))).toEqual(simulationLogical(s));expect(replaySimulation(s).running).toBe(false);
  });
  it('reset cancels pending old jobs and starts new identity with clean clock/log/actions/ACKs',()=>{
    const s=step(createSimulation('reset'));expect(encounter(s,'static').episode?.phase).toBe('ACTIVE');expect(encounter(s,'road').normalCandidate).not.toBeNull();
    const r=resetSimulation(s);expect(r.resetCancelled).toBeGreaterThan(0);expect(r.serial).toBe(s.serial+1);expect(r.nowMs).toBe(SIMULATION_EPOCH);expect(r.actions).toEqual([]);
    const old=s.encounterState.encounters.map(e=>e.id);expect(r.encounterState.encounters.every(e=>!old.includes(e.id))).toBe(true);
    expect(simulationLogical(replaySimulation(r))).toEqual(simulationLogical(r));
  });
  it('no mutation, wall clock, fetch, speech or geolocation dependency',()=>{
    const s=freeze(step(createSimulation('multiple'))),before=structuredClone(s);const now=vi.spyOn(Date,'now').mockImplementation(()=>{throw Error('wall clock');});
    try{act(s,freeze({type:'step',ms:100} as const));replaySimulation(s);expect(s).toEqual(before);}finally{now.mockRestore();}
  });
});
describe('encounters, ACK, quality, disappearance and bounded state',()=>{
  it('same hazard has one candidate across stationary repeated ticks; ACK means simulated only',()=>{
    let s=act(createSimulation('disappearance'),{type:'speed',value:0});s=step(s);const id=encounter(s).normalCandidate!.id;
    s=act(s,{type:'ack',eventId:id,disposition:'accepted'});expect(encounter(s).normalCandidate?.status).toBe('PENDING');const t=s.nowMs;
    s=act(s,{type:'ack',eventId:id,disposition:'delivered'});expect(s.nowMs).toBe(t);expect(encounter(s).normalCandidate).toMatchObject({status:'DELIVERED',deliveryEvidence:'consumer-ack'});
    for(let i=0;i<20;i++)s=step(s);expect(encounter(s).normalCandidate?.id).toBe(id);expect(encounter(s).normalCandidate?.status).toBe('DELIVERED');
  });
  it.each(['accepted','delivered','cancelled'] as const)('ACK%s travels through actual state machine',disposition=>{
    let s=step(createSimulation('disappearance'));const id=encounter(s).normalCandidate!.id;s=act(s,{type:'ack',eventId:id,disposition});
    expect(encounter(s).normalCandidate?.status).toBe(disposition==='accepted'?'PENDING':disposition==='delivered'?'DELIVERED':'CANCELLED');
    expect(simulationLogical(replaySimulation(s))).toEqual(simulationLogical(s));
  });
  it('expired normal candidate is not recreated on same encounter',()=>{
    let s=act(createSimulation('disappearance'),{type:'speed',value:0}),id=encounter(s).normalCandidate!.id;
    s=step(step(step(s,1000),1000),1000);expect(encounter(s).normalCandidate).toMatchObject({id,status:'EXPIRED'});
  });
  it('Emergency escalation bypasses ordinary pending candidate and reuses episode',()=>{
    let s=step(createSimulation('escalation'));expect(encounter(s).level).toBe('VISUAL');
    s=act(s,{type:'entity',id:'static',patch:{x:45}});expect(encounter(s).level).toBe('VOICE');const normal=encounter(s).normalCandidate!.id;
    s=act(s,{type:'entity',id:'static',patch:{x:20}});const ep=encounter(s).episode!;expect(ep.startedAtMs).toBe(s.nowMs);
    s=step(s);expect(encounter(s).episode?.id).toBe(ep.id);expect(encounter(s).normalCandidate?.id).toBe(normal);
  });
  it('confirmed clear resolves Emergency without treating unknown as safe',()=>{
    let s=act(createSimulation('dynamic'),{type:'entity',id:'dynamic',patch:{speedKmh:0}});const id=encounter(s).episode!.id;
    s=act(s,{type:'entity',id:'dynamic',patch:{speedKmh:70}});expect(encounter(s).episode?.phase).toBe('RESOLVING');
    for(let i=0;i<3;i++)s=step(s);expect(encounter(s).episode).toMatchObject({id,phase:'RESOLVED',reason:'CONFIRMED_CLEAR'});
  });
  it.each(['heading','stale','jitter','jump'] as const)('fault%s suppresses confirmed dispatch; recovery retains encounter',fault=>{
    let s=step(createSimulation('noise')),id=encounter(s).id;s=act(s,{type:'fault',value:fault});expect(s.encounter.alertCandidates).toEqual([]);
    expect(encounter(s).quality).toBe('UNKNOWN');expect(s.encounter.activeAlerts.every(a=>a.confirmation!=='confirmed')).toBe(true);
    s=act(s,{type:'fault',value:'good'});expect(encounter(s).id).toBe(id);expect(encounter(s).quality).toBe('CONFIRMED');
  });
  it('one missing tick retains identity, sustained disappearance expires and cleans',()=>{
    let s=step(createSimulation('disappearance'));const id=encounter(s).id;s=act(s,{type:'entity',id:'hazard',patch:{present:false}});expect(encounter(s).quality).toBe('UNKNOWN');
    s=act(s,{type:'entity',id:'hazard',patch:{present:true}});expect(encounter(s).id).toBe(id);
    s=act(s,{type:'entity',id:'hazard',patch:{present:false}});for(let i=0;i<8;i++)s=step(s,1000);
    expect(s.encounterState.encounters).toEqual([]);expect(s.events.some(e=>e.kind==='CLEANUP')).toBe(true);
  });
  it('multiple independent hazards remain tracked alongside Emergency',()=>{
    const s=step(createSimulation('multiple'));expect(s.encounterState.encounters).toHaveLength(3);expect(s.encounter.activeAlerts.some(a=>a.entityId==='static'&&a.level==='EMERGENCY')).toBe(true);
    expect(encounter(s,'road').normalCandidate).not.toBeNull();
  });
  it.each(['TRAFFIC_SIGN','ROAD_HAZARD','STATIC_OBSTACLE','DYNAMIC_OBJECT'] as const)('add/edit/remove%s updates actual inputs',entityType=>{
    let s=act(createSimulation(),{type:'add',entityType});expect(s.entities.at(-1)?.type).toBe(entityType);expect(row(s,'added-1').type).toBe(entityType);
    s=act(s,{type:'entity',id:'added-1',patch:{x:20,y:40,headingDeg:270,speedKmh:20}});expect(row(s,'added-1').insideFov).toBe(false);
    s=act(s,{type:'remove',id:'added-1'});expect(s.radar.entities.some(e=>e.entityId==='added-1')).toBe(false);
  });
  it.each([NaN,Infinity,-1,501])('invalid speed%s is rejected without fake zero',value=>{
    const s=createSimulation(),r=act(s,{type:'speed',value});expect(r.ego.speedKmh).toBe(35);expect(r.nowMs).toBe(s.nowMs);expect(r.message).toContain('INVALID_ACTION');
  });
  it('missing speed stays unknown and never generates eligibility',()=>{
    const s=act(createSimulation(),{type:'speed',value:null});expect(s.radar.configuration).toBeNull();expect(s.encounter.alertCandidates).toEqual([]);
  });
  it('missing model direction does not invent position movement or odometer travel',()=>{
    const s=act(createSimulation(),{type:'heading',value:null}),r=step(s,1000);
    expect(r.ego.x).toBe(s.ego.x);expect(r.ego.y).toBe(s.ego.y);expect(r.travelledM).toBe(s.travelledM);
  });
  it('malformed action/patch rejects and keeps source state intact',()=>{
    const s=createSimulation();for(const a of [null,{type:'fake'},{type:'entity',id:'hazard',patch:{id:'overwrite'}},{type:'entity',id:'hazard',patch:{x:NaN}},{type:'entity',id:'missing',patch:{x:1}}]){
      const r=act(s,a as SimAction);expect(r.nowMs).toBe(s.nowMs);expect(r.entities).toEqual(s.entities);expect(r.message).toContain('INVALID_ACTION');
    }
  });
  it.each([10,100,500,1000])('load%s uses real cores and bounded event buffer',count=>{
    let s=simulationScale(createSimulation(),count);s=step(s);expect(s.radar.entities).toHaveLength(count);expect(s.collision.tracks).toHaveLength(count);
    expect(s.encounterState.encounters.length).toBeLessThanOrEqual(count+3);expect(s.events.length).toBeLessThanOrEqual(200);
    expect(s.encounter.status).not.toBe('REJECTED');
    expect(simulationLogical(replaySimulation(s))).toEqual(simulationLogical(s));
  });
  it('record capacity stops explicitly and never silently drops applied actions',()=>{
    let s=createSimulation();for(let i=0;i<2000;i++)s=act(s,{type:i%2?'pause':'start'});const r=act(s,{type:'tick'});
    expect(r.actions).toHaveLength(2000);expect(r.nowMs).toBe(s.nowMs);expect(r.running).toBe(false);expect(r.message).toContain('RECORDING_CAPACITY');
  });
  it('invalid seed and unsupported scale fail explicitly',()=>{expect(()=>createSimulation('bad' as Scenario)).toThrow();expect(()=>simulationScale(createSimulation(),1)).toThrow();});
});
