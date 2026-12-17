import type { LatLng } from '@/components/map/TripMap';
import { haversineMeters } from './routeGeometry';

export type SafetyVehicle = 'car' | 'scooter';
export interface SafetyEdge { roadLinkId: string; layer: string; vehicles: SafetyVehicle[] }
export interface SafetyRoute { id: string; points: LatLng[]; edges: SafetyEdge[] }
export interface SafetyAnchor { edgeIndex: number; fraction: number }
export interface SafetyEvent {
  id: string; label: string; kind: 'warning' | 'prohibition' | 'speed_limit'; anchor: SafetyAnchor;
  roadLinkId: string; layer: string; appliesHeading: number; vehicles: SafetyVehicle[];
  validFrom: number; validUntil: number; limitKmh?: number; effectUntil?: SafetyAnchor; signCode?: string;
}
export interface SafetyCatalog { version: string; source: 'fixture' | 'verified'; validFrom: number; validUntil: number; route: SafetyRoute; events: SafetyEvent[] }
export interface SafetyPosition { routeDistanceM: number; timestamp: number; accuracyM: number; heading: number | null; roadLinkId: string | null; layer: string | null; confidence: number }
export interface RoadSafetySource { load(route: SafetyRoute, signal: AbortSignal): Promise<SafetyCatalog | null> }
export const unavailableRoadSafetySource: RoadSafetySource = { load: async () => null };
export interface SafetyAlert { event: SafetyEvent; distanceM: number }
export interface SafetyResult { status: 'ready' | 'uncertain' | 'unavailable'; alerts: SafetyAlert[]; prepared: number; currentLimit: number | null; upcomingLimit: SafetyAlert | null; conflict: boolean }
const empty = (status: SafetyResult['status']): SafetyResult => ({ status, alerts: [], prepared: 0, currentLimit: null, upcomingLimit: null, conflict: false });
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0 && v.length <= 200;
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const vehicles = (v: SafetyVehicle[]) => Array.isArray(v) && v.length > 0 && v.every(x => x === 'car' || x === 'scooter');
const interval = (from: number, until: number) => finite(from) && finite(until) && from < until;
const heading = (h: unknown): h is number => finite(h) && h >= 0 && h < 360;
const angle = (a: number, b: number) => Math.abs(((a - b + 540) % 360) - 180);
export function safetyBearing(a: LatLng, b: LatLng) {
  const rad = Math.PI / 180, d = (b[1] - a[1]) * rad;
  return (Math.atan2(Math.sin(d) * Math.cos(b[0] * rad), Math.cos(a[0] * rad) * Math.sin(b[0] * rad) - Math.sin(a[0] * rad) * Math.cos(b[0] * rad) * Math.cos(d)) / rad + 360) % 360;
}
export function safetyMeasure(route: SafetyRoute) {
  const result = [0]; for (let i = 1; i < route.points.length; i++) result.push(result[i - 1] + haversineMeters(route.points[i - 1], route.points[i])); return result;
}
function validRoute(r: SafetyRoute): boolean {
  return !!r && text(r.id) && Array.isArray(r.points) && r.points.length >= 2 && r.points.length <= 20000 && r.points.every(p => Array.isArray(p) && p.length === 2 && finite(p[0]) && finite(p[1]) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180)
    && Array.isArray(r.edges) && r.edges.length === r.points.length - 1 && r.edges.every((e, i) => !!e && text(e.roadLinkId) && text(e.layer) && vehicles(e.vehicles) && haversineMeters(r.points[i], r.points[i + 1]) > 0);
}
function sameRoute(a: SafetyRoute, b: SafetyRoute): boolean {
  return validRoute(b) && a.id === b.id && a.points.length === b.points.length && a.points.every((p, i) => p[0] === b.points[i][0] && p[1] === b.points[i][1])
    && a.edges.every((e, i) => e.roadLinkId === b.edges[i].roadLinkId && e.layer === b.edges[i].layer && [...e.vehicles].sort().join() === [...b.edges[i].vehicles].sort().join());
}
const anchorValid = (a: SafetyAnchor, r: SafetyRoute) => !!a && Number.isInteger(a.edgeIndex) && a.edgeIndex >= 0 && a.edgeIndex < r.edges.length && finite(a.fraction) && a.fraction >= 0 && a.fraction <= 1;
export const safetyAnchorMeters = (a: SafetyAnchor, measure: number[]) => measure[a.edgeIndex] + (measure[a.edgeIndex + 1] - measure[a.edgeIndex]) * a.fraction;
function catalogValid(c: SafetyCatalog, r: SafetyRoute, measure: number[]): boolean {
  return !!c && text(c.version) && ['fixture', 'verified'].includes(c.source) && interval(c.validFrom, c.validUntil) && sameRoute(r, c.route) && Array.isArray(c.events) && c.events.length <= 5000 && new Set(c.events.map(e => e?.id)).size === c.events.length && c.events.every(e =>
    !!e && text(e.id) && text(e.label) && (e.signCode === undefined || (typeof e.signCode === 'string' && e.signCode.length <= 64)) && ['warning', 'prohibition', 'speed_limit'].includes(e.kind) && anchorValid(e.anchor, r) && text(e.roadLinkId) && text(e.layer) && heading(e.appliesHeading) && vehicles(e.vehicles) && interval(e.validFrom, e.validUntil)
    && (e.kind !== 'speed_limit' || (finite(e.limitKmh) && e.limitKmh >= 1 && e.limitKmh <= 200 && anchorValid(e.effectUntil!, r) && safetyAnchorMeters(e.effectUntil!, measure) > safetyAnchorMeters(e.anchor, measure))));
}

/** Evaluates an already associated route position. It does not perform map matching or detect signs. */
export function evaluateRoadSafety(route: SafetyRoute, catalog: SafetyCatalog | null, position: SafetyPosition | null, vehicle: SafetyVehicle, now: number, mode: 'live' | 'fixture' = 'live'): SafetyResult {
  if (!validRoute(route) || !finite(now) || !['car', 'scooter'].includes(vehicle)) return empty('unavailable');
  const measure = safetyMeasure(route);
  if (!catalog || !catalogValid(catalog, route, measure) || (catalog.source === 'fixture' && mode !== 'fixture') || now < catalog.validFrom || now >= catalog.validUntil) return empty('unavailable');
  const p = position;
  if (!p || !finite(p.routeDistanceM) || p.routeDistanceM < 0 || p.routeDistanceM > measure.at(-1)! || !finite(p.timestamp) || now - p.timestamp > 15000 || p.timestamp > now + 1000 || !finite(p.accuracyM) || p.accuracyM < 0 || p.accuracyM > 50 || !finite(p.confidence) || p.confidence < .9 || p.confidence > 1 || !heading(p.heading)) return empty('uncertain');
  let edgeIndex = measure.findIndex((m, i) => i > 0 && m > p.routeDistanceM) - 1;
  if (edgeIndex < 0) edgeIndex = route.edges.length - 1;
  const edge = route.edges[edgeIndex];
  if (p.roadLinkId !== edge.roadLinkId || p.layer !== edge.layer || !edge.vehicles.includes(vehicle) || angle(p.heading, safetyBearing(route.points[edgeIndex], route.points[edgeIndex + 1])) > 45) return empty('uncertain');
  const applicable = catalog.events.filter(e => {
    const at = route.edges[e.anchor.edgeIndex];
    return now >= e.validFrom && now < e.validUntil && e.vehicles.includes(vehicle) && at.vehicles.includes(vehicle) && e.roadLinkId === at.roadLinkId && e.layer === at.layer && angle(e.appliesHeading, safetyBearing(route.points[e.anchor.edgeIndex], route.points[e.anchor.edgeIndex + 1])) <= 45;
  }).map(event => ({ event, distanceM: safetyAnchorMeters(event.anchor, measure) - p.routeDistanceM }));
  const alerts = applicable.filter(a => a.distanceM >= 0 && a.distanceM <= 1000).sort((a, b) => a.distanceM - b.distanceM || a.event.id.localeCompare(b.event.id));
  const active = applicable.filter(a => a.event.kind === 'speed_limit' && a.distanceM <= 0 && p.routeDistanceM < safetyAnchorMeters(a.event.effectUntil!, measure));
  const limits = new Set(active.map(a => a.event.limitKmh!));
  return { status: 'ready', alerts, prepared: applicable.filter(a => a.distanceM >= 0 && a.distanceM <= 1200).length,
    currentLimit: limits.size === 1 ? [...limits][0] : null, conflict: limits.size > 1,
    upcomingLimit: alerts.find(a => a.event.kind === 'speed_limit' && a.distanceM > 0) ?? null };
}
