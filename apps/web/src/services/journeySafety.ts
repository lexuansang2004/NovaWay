import type { NavRoute } from './journeyNavigation';
import type { DeviceFix } from './deviceLocation';
import { buildSegmentLengths, haversineMeters } from './routeGeometry';
import { evaluateRoadSafety, type SafetyCatalog, type SafetyPosition, type SafetyResult, type SafetyVehicle } from './roadSafety';
import { resolveTrafficSign } from './trafficSignDictionary';
export interface JourneySafetyContext { tripId: string; route: NavRoute; vehicle: SafetyVehicle }
export interface JourneySafetySnapshot { catalog: SafetyCatalog; position: SafetyPosition; turnSignal: 'left'|'right'|'none'|'unknown' }
export interface JourneySafetySource { subscribe(context: JourneySafetyContext, receive: (snapshot: JourneySafetySnapshot|null)=>void): ()=>void }
/** No live catalog is published until a source and its route association are verified. */
export const unavailableJourneySafetySource: JourneySafetySource = { subscribe: (_context, receive)=>{receive(null);return ()=>{};} };
export const emptyJourneySafety = (status: SafetyResult['status']='unavailable'): SafetyResult=>({status,alerts:[],prepared:0,currentLimit:null,upcomingLimit:null,conflict:false});
export function evaluateJourneySafety(context: JourneySafetyContext, snapshot: JourneySafetySnapshot|null, meters: number, quality: boolean, now: number, mode: 'live'|'fixture'='live'): SafetyResult {
  if(!snapshot)return emptyJourneySafety();
  if(!quality)return emptyJourneySafety('uncertain');
  try {
    const r=snapshot.catalog?.route,p=snapshot.position;
    if(!r||r.id!==context.route.id||!Array.isArray(r.points)||r.points.length!==context.route.polyline.length||!r.points.every((point,i)=>Array.isArray(point)&&point[0]===context.route.polyline[i][0]&&point[1]===context.route.polyline[i][1]))return emptyJourneySafety();
    if(!p||!Number.isFinite(meters)||Math.abs(p.routeDistanceM-meters)>Math.max(30,p.accuracyM))return emptyJourneySafety('uncertain');
    const result=evaluateRoadSafety(r,snapshot.catalog,p,context.vehicle,now,mode);
    // A limit already in effect belongs in the current-limit badge, not an ahead announcement.
    return {...result,alerts:result.alerts.filter(a=>a.event.kind!=='speed_limit'||a.distanceM>0)};
  } catch { return emptyJourneySafety(); }
}
/** Labels from providers never become speech; speed codes must agree with the checked limit. */
export function journeySignCodes(result: SafetyResult): string[] {
  if(result.status!=='ready')return [];
  return result.alerts.flatMap(({event})=>{
    const expected=event.kind==='speed_limit'?`P.127(${event.limitKmh})`:null;
    const d=resolveTrafficSign(event.signCode??expected??'');
    if(!d||(expected&&d.code!==expected)||(!expected&&d.code.startsWith('P.127')))return [];
    return [d.code];
  });
}
export interface SafetyVoicePreference { version:1; enabled:boolean; mode:'standard'|'beginner' }
const memory=new Map<string,SafetyVoicePreference>();
export const safetyVoicePreferenceKey=(user:string)=>'novaway.safety-voice.v1:'+user;
export function parseSafetyVoicePreference(raw:string|null):SafetyVoicePreference {
  try { const p=JSON.parse(raw??'null');if(p?.version===1&&typeof p.enabled==='boolean'&&['standard','beginner'].includes(p.mode))return {version:1,enabled:p.enabled,mode:p.mode}; } catch { /* Use the documented defaults. */ }
  return {version:1,enabled:true,mode:'standard'};
}
export function readSafetyVoicePreference(user:string):SafetyVoicePreference {
  if(memory.has(user))return memory.get(user)!;
  try{return parseSafetyVoicePreference(localStorage.getItem(safetyVoicePreferenceKey(user)));}catch{return parseSafetyVoicePreference(null);}
}
export function saveSafetyVoicePreference(user:string,enabled:boolean,mode:SafetyVoicePreference['mode']):boolean {
  const p:SafetyVoicePreference={version:1,enabled,mode};
  try{localStorage.setItem(safetyVoicePreferenceKey(user),JSON.stringify(p));memory.delete(user);return true;}catch{memory.set(user,p);return false;}
}

export const terrainDemoBbox = '10.7699,106.6999,10.7721,106.7001';
export const terrainDemoHazardId = '00000000-0000-4000-8000-000000000052';
export const terrainDemoLifetimeMs = 120_000;
export const terrainDemoCacheMs = 15_000;
const terrainRoute: NavRoute['polyline'] = [[10.77, 106.7], [10.771, 106.7], [10.772, 106.7]];
const terrainLengths = buildSegmentLengths(terrainRoute);
const terrainTotal = terrainLengths[0] + terrainLengths[1];
const anchor: NavRoute['polyline'][number] = [10.7715, 106.7];
const hazardMeters = terrainLengths[0] + terrainLengths[1] * 0.5;

export interface TerrainDemoLease {
  mode: 'SYNTHETIC_TERRAIN_DEMO';
  version: 1;
  runId: string;
  hazard: { lat: number; lng: number; severity: 'warning' | 'danger'; kind: 'pothole' };
  active(): boolean;
  ownsSession(user: string, token: string): boolean;
  ownsFix(fix: DeviceFix): boolean;
  startedAt(): number | null;
  onRevoke(listener: () => void): () => void;
}
export interface TerrainDemoHazard {
  id: string;
  severity: 'warning' | 'danger';
  description: string | null;
  lateralM: number;
}
export interface TerrainDemoCue extends TerrainDemoHazard {
  key: string;
  aheadM: number;
  expires: number;
  valid: () => boolean;
}
export interface TerrainDemoState {
  phase: 'off' | 'waiting' | 'loading' | 'unavailable' | 'clear' | 'warning';
  cue: TerrainDemoCue | null;
}

export function terrainDemoAllowed(dev: boolean, origin: string, api: string) {
  return dev && origin === 'http://127.0.0.1:5197' && api === 'http://127.0.0.1:5319/api';
}

export function readTerrainDemoLease(api: string): TerrainDemoLease | null {
  if (!import.meta.env.DEV || !terrainDemoAllowed(true, window.location.origin, api)) return null;
  const lease = (window as Window & { __novawayTerrainDemo?: TerrainDemoLease }).__novawayTerrainDemo;
  if (!lease || lease.mode !== 'SYNTHETIC_TERRAIN_DEMO' || lease.version !== 1 ||
      typeof lease.runId !== 'string' || !lease.runId.length || lease.runId.length > 80 ||
      !['active', 'ownsSession', 'ownsFix', 'startedAt', 'onRevoke'].every(key => typeof lease[key as keyof TerrainDemoLease] === 'function') ||
      lease.hazard?.kind !== 'pothole' || ![lease.hazard.lat, lease.hazard.lng].every(Number.isFinite) ||
      !['warning', 'danger'].includes(lease.hazard.severity)) return null;
  return lease;
}

export function matchesTerrainDemoRoute(route: NavRoute | null): boolean {
  return route?.id === 'route-0' && route.polyline.length === terrainRoute.length &&
    terrainRoute.every(([lat, lng], i) => route.polyline[i]?.length === 2 && route.polyline[i][0] === lat && route.polyline[i][1] === lng);
}

export function terrainDemoValidUntil(lease: TerrainDemoLease, now: number): number | null {
  const start = lease.startedAt();
  return start !== null && Number.isFinite(start) && start <= now && now < start + terrainDemoLifetimeMs
    ? start + terrainDemoLifetimeMs : null;
}

export function projectTerrainDemoFix(fix: DeviceFix, meters: number, now: number): number | null {
  const { latitude, longitude, accuracy, timestamp } = fix;
  if (![latitude, longitude, accuracy, timestamp, meters, now].every(Number.isFinite) ||
      latitude < terrainRoute[0][0] || latitude > terrainRoute[2][0] || Math.abs(longitude) > 180 ||
      accuracy < 0 || accuracy > 50 || now - timestamp > terrainDemoCacheMs || timestamp > now + 1000 ||
      meters < 0 || meters > terrainTotal ||
      haversineMeters([latitude, longitude], [latitude, terrainRoute[0][1]]) > 5) return null;
  return haversineMeters(terrainRoute[0], [latitude, terrainRoute[0][1]]);
}

function hasTerrainFields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}

/** Undefined denotes an invalid response. Null is a valid empty result. */
export function parseTerrainDemoResponse(payload: unknown, manifest: TerrainDemoLease['hazard']): TerrainDemoHazard | null | undefined {
  if (!hasTerrainFields(payload, ['warnings']) || !Array.isArray(payload.warnings) || payload.warnings.length > 16 ||
      manifest.kind !== 'pothole') return undefined;
  let point: TerrainDemoHazard | null = null;
  for (const row of payload.warnings as unknown[]) {
    if (!hasTerrainFields(row, ['id', 'location', 'severity', 'description']) || row.id !== terrainDemoHazardId ||
        !hasTerrainFields(row.location, ['lat', 'lng'])) return undefined;
    const { lat, lng } = row.location;
    const { severity, description } = row;
    if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng) ||
        Math.abs(lat) > 90 || Math.abs(lng) > 180 || lat !== manifest.lat || lng !== manifest.lng ||
        (severity !== 'warning' && severity !== 'danger') || severity !== manifest.severity ||
        (description !== null && (typeof description !== 'string' || description.length > 240)) ||
        (point !== null && point.description !== description)) return undefined;
    point = { id: row.id, severity, description, lateralM: haversineMeters([lat, lng], anchor) };
  }
  return point;
}

export function terrainWarningInWindow(aheadM: number, lateralM: number) {
  return Number.isFinite(aheadM) && aheadM > 0 && aheadM <= 100 &&
    Number.isFinite(lateralM) && lateralM >= 0 && lateralM <= 5;
}

export function terrainDemoDistance(point: TerrainDemoHazard, progressM: number): number | null {
  const aheadM = hazardMeters - progressM;
  return terrainWarningInWindow(aheadM, point.lateralM) ? aheadM : null;
}

export function terrainResponseCurrent<T>(issued: T, current: T | null, stillEligible: boolean, aborted: boolean): boolean {
  return issued === current && stillEligible && !aborted;
}
