import { describe,it,expect,vi } from 'vitest';
import { createRoadSafetyFixture } from '../qa/roadSafetyFixture';
import type { NavRoute } from './journeyNavigation';
import {
  matchesTerrainDemoRoute, parseTerrainDemoResponse, projectTerrainDemoFix, terrainDemoAllowed, terrainDemoDistance,
  terrainDemoHazardId, terrainDemoValidUntil, terrainResponseCurrent, terrainWarningInWindow, type TerrainDemoLease,
} from './journeySafety';
import { evaluateJourneySafety,journeySignCodes,parseSafetyVoicePreference,saveSafetyVoicePreference,readSafetyVoicePreference,unavailableJourneySafetySource, type JourneySafetyContext } from './journeySafety';
function setup(){const f=createRoadSafetyFixture();const context:JourneySafetyContext={tripId:'trip',vehicle:'scooter',route:{id:f.route.id,polyline:f.route.points,steps:[],distance_m:2000,duration_seconds:100}};const snapshot={catalog:f.catalog,position:f.position(800),turnSignal:'none' as const};return{f,context,snapshot};}
describe('journey safety integration gates',()=>{
  it('shows an active speed limit separately and never announces it as ahead',()=>{const {f,context,snapshot}=setup();snapshot.position=f.position(f.firstMeters);const r=evaluateJourneySafety(context,snapshot,0,true,f.now,'fixture');expect(r.currentLimit).toBe(60);expect(journeySignCodes(r)).not.toContain('P.127(60)');});
  it('live rejects a fixture and default source is unavailable',()=>{const {f,context,snapshot}=setup();expect(evaluateJourneySafety(context,snapshot,snapshot.position.routeDistanceM,true,f.now).status).toBe('unavailable');const receive=vi.fn();unavailableJourneySafetySource.subscribe(context,receive)();expect(receive).toHaveBeenCalledWith(null);});
  it('binds exact route/shape, quality and measured progress',()=>{const {f,context,snapshot}=setup(),m=snapshot.position.routeDistanceM;expect(evaluateJourneySafety(context,snapshot,m,true,f.now,'fixture').status).toBe('ready');expect(evaluateJourneySafety(context,snapshot,m,false,f.now,'fixture').status).toBe('uncertain');expect(evaluateJourneySafety(context,snapshot,m+31,true,f.now,'fixture').status).toBe('uncertain');expect(evaluateJourneySafety({...context,route:{...context.route,id:'other'}},snapshot,m,true,f.now,'fixture').status).toBe('unavailable');expect(evaluateJourneySafety({...context,route:{...context.route,polyline:[[10,106],[11,106]]}},snapshot,m,true,f.now,'fixture').status).toBe('unavailable');});
  it('stale position, invalid payload and wrong layer cannot produce live limits',()=>{const {f,context,snapshot}=setup(),m=snapshot.position.routeDistanceM;expect(evaluateJourneySafety(context,{...snapshot,position:{...snapshot.position,timestamp:f.now-16000}},m,true,f.now,'fixture').status).toBe('uncertain');expect(evaluateJourneySafety(context,{...snapshot,position:{...snapshot.position,layer:'bridge'}},m,true,f.now,'fixture').status).toBe('uncertain');expect(evaluateJourneySafety(context,{} as typeof snapshot,m,true,f.now,'fixture').status).toBe('unavailable');});
  it('derives checked speed values and never speaks raw source labels or contradictory codes',()=>{const {f,context,snapshot}=setup(),m=snapshot.position.routeDistanceM;const r=evaluateJourneySafety(context,snapshot,m,true,f.now,'fixture');expect(journeySignCodes(r)).toEqual(['P.127(40)','P.127(30)']);r.alerts[0].event.signCode='P.127(90)';expect(journeySignCodes(r)).toEqual(['P.127(30)']);r.alerts.find(a=>a.event.id==='ahead-30')!.event.signCode='Injected source text';expect(journeySignCodes(r)).toEqual([]);expect(journeySignCodes({...r,status:'uncertain'})).toEqual([]);});
  it('preference is user scoped, validates content and stores only enabled/mode',()=>{const store=new Map<string,string>();vi.stubGlobal('localStorage',{getItem:(k:string)=>store.get(k)??null,setItem:(k:string,v:string)=>store.set(k,v)});expect(parseSafetyVoicePreference('{bad')).toEqual({version:1,enabled:true,mode:'standard'});expect(saveSafetyVoicePreference('one',false,'beginner')).toBe(true);expect(readSafetyVoicePreference('one').enabled).toBe(false);expect(readSafetyVoicePreference('two').enabled).toBe(true);expect(JSON.parse([...store.values()][0])).toEqual({version:1,enabled:false,mode:'beginner'});vi.unstubAllGlobals();});
  it('retains a preference in RAM when storage is unavailable',()=>{vi.stubGlobal('localStorage',{getItem:()=>{throw Error();},setItem:()=>{throw Error();}});expect(saveSafetyVoicePreference('private-tab',false,'standard')).toBe(false);expect(readSafetyVoicePreference('private-tab').enabled).toBe(false);vi.unstubAllGlobals();});
});

describe('Terrain demo contract', () => {
  const manifest = { lat: 10.7715, lng: 106.7, kind: 'pothole', severity: 'warning' } as const;
  const row = { id: terrainDemoHazardId, location: { lat: manifest.lat, lng: manifest.lng }, severity: manifest.severity, description: 'Ổ gà mẫu' };
  const route: NavRoute = { id: 'route-0', polyline: [[10.77, 106.7], [10.771, 106.7], [10.772, 106.7]], steps: [], distance_m: 220, duration_seconds: 90 };

  it('TC-04 TC-06 includes 5 m lateral and 100 m ahead with positive distance only', () => {
    expect(terrainWarningInWindow(100, 5)).toBe(true);
    expect(terrainWarningInWindow(100.001, 5)).toBe(false);
    expect(terrainWarningInWindow(90, 5.001)).toBe(false);
    expect(terrainWarningInWindow(0, 0)).toBe(false);
    expect(terrainWarningInWindow(-0.001, 0)).toBe(false);
    expect(terrainWarningInWindow(NaN, 0)).toBe(false);
    expect(matchesTerrainDemoRoute(route)).toBe(true);
    expect(matchesTerrainDemoRoute({ ...route, polyline: [...route.polyline].reverse() })).toBe(false);
    expect(matchesTerrainDemoRoute(null)).toBe(false);
    const point = parseTerrainDemoResponse({ warnings: [row] }, manifest)!;
    expect(terrainDemoDistance(point, 55.6)).toBeNull();
    expect(terrainDemoDistance(point, 88.96)).toBeCloseTo(77.83, 2);
    expect(terrainDemoDistance(point, 177.9)).toBeNull();
    const side = parseTerrainDemoResponse({ warnings: [{ ...row, location: { lat: manifest.lat, lng: 106.7001 } }] }, { ...manifest, lng: 106.7001 })!;
    expect(terrainDemoDistance(side, 88.96)).toBeNull();
  });

  it('TC-07 rejects stale/bad fixes and malformed, unlisted or conflicting API data', () => {
    const fix = { latitude: 10.7708, longitude: 106.7, accuracy: 5, timestamp: 1000 };
    expect(projectTerrainDemoFix(fix, 88.96, 1000)).toBeCloseTo(88.96, 2);
    for (const malformed of [
      { ...row, id: 'unknown' },
      { ...row, location: { lat: NaN, lng: 106.7 } },
      { ...row, location: { lat: 10.7715, lng: Infinity } },
      { ...row, location: { lat: '10.7715', lng: 106.7 } },
      { ...row, location: { lat: 91, lng: 106.7 } },
      { ...row, source: 'verified' },
      { ...row, severity: 'danger' },
    ]) expect(parseTerrainDemoResponse({ warnings: [malformed] }, manifest)).toBeUndefined();
    expect(parseTerrainDemoResponse({ warnings: [row, { ...row, description: 'Khác' }] }, manifest)).toBeUndefined();
    expect(projectTerrainDemoFix(fix, 88.96, 16001)).toBeNull();
    expect(projectTerrainDemoFix({ ...fix, longitude: 106.7001 }, 88.96, 1000)).toBeNull();
    const lease = { startedAt: () => 1000 } as TerrainDemoLease;
    expect(terrainDemoValidUntil(lease, 120999)).toBe(121000);
    expect(terrainDemoValidUntil(lease, 121000)).toBeNull();
  });

  it('TC-08 TC-09 distinguishes empty results and coalesces exact duplicate points', () => {
    expect(parseTerrainDemoResponse({ warnings: [] }, manifest)).toBeNull();
    expect(parseTerrainDemoResponse(undefined, manifest)).toBeUndefined();
    expect(parseTerrainDemoResponse({ warnings: [row, row] }, manifest)).toEqual(parseTerrainDemoResponse({ warnings: [row] }, manifest));
  });

  it('TC-10 discards a result from an earlier generation even if it completes without abort', async () => {
    const first = { trip: 'a' };
    const second = { trip: 'b' };
    let current = first;
    let resolve!: () => void;
    const done = new Promise<void>(r => { resolve = r; });
    const result = done.then(() => terrainResponseCurrent(first, current, true, false));
    current = second;
    resolve();
    await expect(result).resolves.toBe(false);
    expect(terrainResponseCurrent(second, second, false, false)).toBe(false);
    expect(terrainResponseCurrent(second, second, true, true)).toBe(false);
    expect(terrainResponseCurrent(second, second, true, false)).toBe(true);
  });

  it('TC-12 requires the development build and both exact approved origins', () => {
    expect(terrainDemoAllowed(true, 'http://127.0.0.1:5197', 'http://127.0.0.1:5319/api')).toBe(true);
    expect(terrainDemoAllowed(false, 'http://127.0.0.1:5197', 'http://127.0.0.1:5319/api')).toBe(false);
    expect(terrainDemoAllowed(true, 'http://127.0.0.1:5198', 'http://127.0.0.1:5319/api')).toBe(false);
    expect(terrainDemoAllowed(true, 'http://127.0.0.1:5197', 'http://127.0.0.1:5318/api')).toBe(false);
  });
});
