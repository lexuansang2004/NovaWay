import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ApiError, apiClient } from '@/lib/apiClient';
import { API_BASE_URL } from '@/lib/endpoints';
import { getToken } from './authService';
import type { MotionSample } from './deviceMotion';
import { journeyIsVisible, observeJourneyVisibility } from './journeyVisibility';
import {
  matchesTerrainDemoRoute, parseTerrainDemoResponse, projectTerrainDemoFix, readTerrainDemoLease,
  terrainDemoBbox, terrainDemoCacheMs, terrainDemoDistance, terrainDemoValidUntil, terrainResponseCurrent,
  type TerrainDemoHazard, type TerrainDemoLease, type TerrainDemoState,
} from './journeySafety';
import { JourneySafetyContext } from '@/contexts/journeySafetyContext';
import { emptyJourneySafety, evaluateJourneySafety, type JourneySafetyContext as Context, type JourneySafetySnapshot } from './journeySafety';
import type { useJourneyNavigation } from './useJourneyNavigation';
export function useJourneySafety(tripId:string|undefined,nav:ReturnType<typeof useJourneyNavigation>,now:number) {
  const adapter=useContext(JourneySafetyContext);
  const context=useMemo<Context|null>(()=>tripId&&nav.guiding&&nav.route&&nav.plan?{tripId,route:nav.route,vehicle:nav.plan.transport_mode}:null,[tripId,nav.guiding,nav.route,nav.plan]);
  const [received,setReceived]=useState<{context:Context;snapshot:JourneySafetySnapshot|null}|null>(null);
  useEffect(()=>{
    if(!context){setReceived(null);return;}
    let active=true,release:(()=>void)|undefined;
    setReceived(null);
    try{release=adapter.source.subscribe(context,snapshot=>{if(active)setReceived({context,snapshot});});}catch{active=false;setReceived({context,snapshot:null});}
    return()=>{active=false;try{release?.();}catch{/* Source cleanup must not retain an old journey. */}};
  },[context,adapter.source]);
  const snapshot=received?.context===context?received?.snapshot??null:null;
  const result=useMemo(()=>context?evaluateJourneySafety(context,snapshot,nav.progress.meters,nav.quality&&nav.progress.outside<3&&!nav.progress.arrived,Math.max(now,Date.now()),adapter.mode):emptyJourneySafety(),[context,snapshot,nav.progress.meters,nav.quality,nav.progress.outside,nav.progress.arrived,now,adapter.mode]);
  return {result,snapshot,context,mode:adapter.mode};
}

type Navigation = ReturnType<typeof useJourneyNavigation>;

interface TerrainScope {
  lease: TerrainDemoLease;
  user: string;
  token: string;
  trip: string;
  route: NonNullable<Navigation['route']>;
  request: AbortController | null;
  lastFix: number;
  lastStart: number;
  progress: number;
  projected: number;
  forwardAt: number;
  fixUntil: number;
  cache: { point: TerrainDemoHazard | null; until: number } | null;
  failed: boolean;
  retryAt: number;
  retries: number;
}

const initialTerrainView: TerrainDemoState = { phase: 'off', cue: null };

export function useTerrainDemo(user: string, trip: string | undefined, full: boolean, nav: Navigation, sample: MotionSample | null, clock: number) {
  const lease = readTerrainDemoLease(API_BASE_URL);
  const scopeRef = useRef<TerrainScope | null>(null);
  const endingTrip = useRef<string | undefined>(undefined);
  const lastAcceptedFix = useRef(-Infinity);
  const [view, setView] = useState(initialTerrainView);

  const invalidate = useCallback(() => {
    const previous = scopeRef.current;
    scopeRef.current = null;
    previous?.request?.abort();
  }, []);

  function stopForEnd() {
    endingTrip.current = trip;
    invalidate();
    setView(initialTerrainView);
  }

  function scopeActive(scope: TerrainScope) {
    return scopeRef.current === scope && scope.lease.active() &&
      scope.lease.ownsSession(scope.user, scope.token) && getToken() === scope.token &&
      journeyIsVisible() && window.location.pathname === '/start-trip';
  }

  function show(scope: TerrainScope, now: number) {
    const cache = scope.cache;
    const deadline = terrainDemoValidUntil(scope.lease, now);
    const phase = cache && now < cache.until ? 'clear' : scope.request ? 'loading' : scope.failed ? 'unavailable' : 'waiting';
    const expires = Math.min(cache?.until ?? 0, deadline ?? 0, scope.fixUntil, scope.forwardAt + terrainDemoCacheMs);
    const aheadM = cache?.point ? terrainDemoDistance(cache.point, scope.progress) : null;
    const valid = () => scopeActive(scope) && scope.cache === cache && !!cache?.point &&
      Date.now() < Math.min(expires, scope.forwardAt + terrainDemoCacheMs, scope.fixUntil) &&
      terrainDemoDistance(cache.point, scope.progress) !== null;
    if (cache?.point && aheadM !== null && now < expires && valid()) {
      const cue = { ...cache.point, aheadM, expires, key: 'terrain-demo:' + scope.trip + ':' + scope.lease.runId + ':' + cache.point.id, valid };
      setView(current => current.cue?.key === cue.key && current.cue.aheadM === cue.aheadM && current.cue.expires === expires && current.cue.valid()
        ? current : { phase: 'warning', cue });
    } else {
      setView(current => current.phase === phase && !current.cue ? current : { phase, cue: null });
    }
  }

  function request(scope: TerrainScope, now: number) {
    const controller = new AbortController();
    scope.request = controller;
    scope.lastStart = now;
    if (scope.failed) scope.retries++;
    const timeout = window.setTimeout(() => controller.abort(new DOMException('Terrain request timeout', 'TimeoutError')), 5000);
    const query = new URLSearchParams({ bbox: terrainDemoBbox });
    void apiClient.get<unknown>('/terrain-warnings?' + query, scope.token, { signal: controller.signal }).then(payload => {
      const receivedAt = Date.now();
      if (!terrainResponseCurrent(scope, scopeRef.current, scopeActive(scope) &&
          scope.request === controller && receivedAt <= scope.fixUntil &&
          terrainDemoValidUntil(scope.lease, receivedAt) !== null, controller.signal.aborted)) return;
      const point = parseTerrainDemoResponse(payload, scope.lease.hazard);
      scope.failed = point === undefined;
      scope.retryAt = point === undefined ? Infinity : 0;
      scope.retries = 0;
      scope.cache = point === undefined ? null : { point, until: receivedAt + terrainDemoCacheMs };
    }).catch((error: unknown) => {
      if (!scopeActive(scope) || scope.request !== controller) return;
      const status = error instanceof ApiError ? error.status : 0;
      scope.cache = null;
      scope.failed = true;
      if (status === 429 && error instanceof ApiError) scope.retryAt = Date.now() + 1000 * (error.retryAfterSeconds ?? 60);
      else scope.retryAt = status === 0 || status >= 500 ? Date.now() + terrainDemoCacheMs : Infinity;
    }).finally(() => {
      window.clearTimeout(timeout);
      if (!scopeActive(scope) || scope.request !== controller) return;
      scope.request = null;
      show(scope, Date.now());
    });
  }

  useLayoutEffect(() => {
    const stop = () => { invalidate(); setView(initialTerrainView); };
    const visibility = () => { if (!journeyIsVisible()) stop(); };
    if (!lease) return;
    const removeVisibility = observeJourneyVisibility(visibility);
    const removeRevocation = lease.onRevoke(stop);
    return () => { invalidate(); removeVisibility(); removeRevocation(); };
  }, [lease, invalidate]);

  useLayoutEffect(() => {
    const showWithoutCue = (phase: TerrainDemoState['phase']) =>
      setView(current => current.phase === phase && !current.cue ? current : { phase, cue: null });
    const token = getToken();
    if (!lease?.active() || !trip || trip === endingTrip.current || !full ||
        window.location.pathname !== '/start-trip' || !journeyIsVisible() ||
        !token || !lease.ownsSession(user, token)) {
      invalidate();
      showWithoutCue('off');
      return;
    }
    const route = nav.route;
    const current = scopeRef.current;
    if (current && (current.user !== user || current.trip !== trip || current.token !== token || current.route !== route)) invalidate();
    const fix = sample?.fix;
    const now = Math.max(clock, Date.now());
    if (!route || !matchesTerrainDemoRoute(route) || !nav.guiding || !fix || !nav.quality ||
        nav.progress.outside !== 0 || nav.progress.arrived || !lease.ownsFix(fix) || terrainDemoValidUntil(lease, now) === null) {
      invalidate();
      showWithoutCue('waiting');
      return;
    }

    // Progress and the sample arrive in separate renders. Evaluate only the matching pair.
    if (nav.progress.timestamp !== fix.timestamp) return;
    const projected = projectTerrainDemoFix(fix, nav.progress.meters, now);
    if (projected === null) {
      invalidate();
      showWithoutCue('waiting');
      return;
    }

    if (!scopeRef.current && fix.timestamp <= lastAcceptedFix.current) {
      showWithoutCue('waiting');
      return;
    }
    const scope = scopeRef.current ?? {
      lease, trip, user, token, route, request: null, lastFix: -Infinity, lastStart: -Infinity,
      progress: 0, projected, forwardAt: -Infinity, fixUntil: 0, cache: null, failed: false, retryAt: 0, retries: 0,
    };
    scopeRef.current = scope;
    if (fix.timestamp > scope.lastFix) {
      if (projected > scope.projected && nav.progress.meters > scope.progress) scope.forwardAt = fix.timestamp;
      if (projected < scope.projected) scope.forwardAt = -Infinity;
      scope.projected = projected;
      scope.lastFix = fix.timestamp;
      lastAcceptedFix.current = fix.timestamp;
      scope.progress = nav.progress.meters;
      scope.fixUntil = fix.timestamp + terrainDemoCacheMs;
      const retryAllowed = !scope.failed || (scope.retries < 1 && now >= scope.retryAt);
      if (!scope.request && (!scope.cache || now >= scope.cache.until) && now - scope.lastStart >= 5000 && retryAllowed) {
        scope.cache = null;
        request(scope, now);
      }
    }
    show(scope, now);
  }, [user, trip, full, nav.route, nav.guiding, nav.quality, nav.progress, sample, lease, clock, invalidate]);

  return { view, stopForEnd };
}
