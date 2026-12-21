import { useEffect, useRef, useState } from 'react';
import { calculateNavigation, findDestinations, navigationEnabled, navigationError, navigationStatus, navigationBudgetMessage, isNavigationBudgetError, usableOrigin, type NavPlace, type NavPlan } from './journeyNavigation';
import { advanceNavigation, initialProgress, pauseNavigation } from './navigationProgress';
import type { DeviceFix } from './deviceLocation';
import type { MotionSample } from './deviceMotion';
import { ApiError } from '@/lib/apiClient';
import { NavigationOriginError, useNavigationOrigin } from './useNavigationOrigin';
import { allowTransientRerouteRetry, assessReroute, canAutoReroute, clearRerouteSamples, markRerouteRequested, newRerouteEvidence } from './navigationReroute';
import { journeyIsVisible, observeJourneyVisibility } from './journeyVisibility';
export function useJourneyNavigation(tripId: string | undefined, fix: DeviceFix | null, sample: MotionSample | null, now: number, location: { locating: boolean; error: string; locate: () => void }) {
  const origin = useNavigationOrigin(tripId, fix, location.locating, location.error, location.locate);
  const [available, setAvailable] = useState(false), [open, setOpen] = useState(false), [picking, setPicking] = useState(false);
  const [destination, setDestination] = useState<NavPlace | null>(null), [places, setPlaces] = useState<NavPlace[]>([]);
  const [plan, setPlan] = useState<NavPlan | null>(null), [selected, setSelected] = useState(0), [guiding, setGuiding] = useState(false);
  const [progress, setProgress] = useState(initialProgress), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const [budgetExhausted, setBudgetExhausted] = useState(false);
  const [rerouting, setRerouting] = useState(false);
  const reroute = useRef<AbortController | null>(null), evidence = useRef(newRerouteEvidence());
  const request = useRef<AbortController | null>(null), generation = useRef(0);
  const cancelRequest = () => { generation.current++; request.current?.abort(); request.current = null; setBusy(false); };
  function stopReroute(reset = false) {
    reroute.current?.abort();
    reroute.current = null;
    setRerouting(false);
    if (reset) evidence.current = newRerouteEvidence();
  }
  useEffect(() => {
    const requestRef = request, generationRef = generation, rerouteRef = reroute;
    rerouteRef.current?.abort(); rerouteRef.current = null;
    evidence.current = newRerouteEvidence(); setRerouting(false);
    const g = ++generation.current, controller = new AbortController(); request.current?.abort(); request.current = controller;
    setAvailable(false); setDestination(null); setPlan(null); setPlaces([]); setSelected(0); setGuiding(false); setProgress(initialProgress()); setOpen(false); setPicking(false); setBusy(false); setError(''); setBudgetExhausted(false);
    if (tripId && navigationEnabled) void navigationStatus(controller.signal).then(s => { if (generation.current === g && !controller.signal.aborted) setAvailable(s.enabled === true && s.provider === 'here'); }).catch(() => {});
    return () => { generationRef.current++; controller.abort(); requestRef.current?.abort(); rerouteRef.current?.abort(); };
  }, [tripId]);
  const route = plan?.routes[selected] ?? null;
  // A newly delivered fix can precede the next one-second UI clock tick.
  const currentTime = Math.max(now, Date.now());
  const quality = !!sample && !sample.discontinuity && usableOrigin(sample.fix, currentTime, 50, 15000);
  useEffect(() => {
    if (guiding && route && quality && sample) setProgress(p => advanceNavigation(route.polyline, sample.fix, p));
    else if (guiding && !quality) setProgress(pauseNavigation);
  }, [sample, quality, guiding, route]);
  useEffect(() => observeJourneyVisibility(() => {
    if (journeyIsVisible()) return;
    reroute.current?.abort(); reroute.current = null;
    evidence.current = clearRerouteSamples(evidence.current);
    setRerouting(false);
  }), []);
  useEffect(() => {
    if (!guiding || !tripId || !destination || !route || progress.arrived || !journeyIsVisible()) return;
    if (progress.recovery !== undefined || !sample || !quality || !usableOrigin(sample.fix, currentTime, 35, 10_000)) {
      if (reroute.current) {
        stopReroute();
        evidence.current = allowTransientRerouteRetry(evidence.current);
      }
      evidence.current = clearRerouteSamples(evidence.current);
      return;
    }
    if (progress.timestamp !== sample.fix.timestamp) return;
    if (progress.rejoining) {
      evidence.current = clearRerouteSamples(evidence.current);
      return;
    }
    const outside = progress.outside > 0;
    evidence.current = assessReroute(evidence.current, sample.fix, outside);
    if (!outside && reroute.current) {
      reroute.current.abort(); reroute.current = null; setRerouting(false);
    }
    if (!outside || busy || budgetExhausted || reroute.current || !navigator.onLine ||
      !canAutoReroute(evidence.current, sample.fix, currentTime)) return;
    const controller = new AbortController();
    reroute.current = controller;
    evidence.current = markRerouteRequested(evidence.current, currentTime);
    setRerouting(true); setError('');
    void calculateNavigation(tripId, sample.fix, destination, controller.signal).then(result => {
      if (controller.signal.aborted || reroute.current !== controller) return;
      setPlan(result); setSelected(0); setProgress(initialProgress());
    }).catch(error => {
      if (controller.signal.aborted || reroute.current !== controller) return;
      if (isNavigationBudgetError(error)) setBudgetExhausted(true);
      if (error instanceof TypeError || (error instanceof ApiError && (
        error.status === 408 || error.status >= 500 || error.errorCode === 'NAV_ORIGIN_STALE'
      ))) evidence.current = allowTransientRerouteRetry(evidence.current);
      setError(navigationError(error));
      if (error instanceof ApiError && [401, 403, 404, 409].includes(error.status)) {
        setPlan(null); setGuiding(false); setProgress(initialProgress());
      }
    }).finally(() => {
      if (reroute.current !== controller) return;
      reroute.current = null; setRerouting(false);
    });
  }, [busy, budgetExhausted, currentTime, destination, guiding, progress, quality, route, sample, tripId]);
  async function run(work: (signal: AbortSignal) => Promise<void>) {
    if (budgetExhausted) { setError(navigationBudgetMessage); return; }
    cancelRequest(); const g = generation.current, c = new AbortController(); request.current = c; setBusy(true); setError('');
    try { await work(c.signal); } catch (e) { if (generation.current === g && !c.signal.aborted) {
      if (!(e instanceof DOMException && e.name === 'AbortError')) setError(e instanceof NavigationOriginError ? e.message : navigationError(e));
      if (isNavigationBudgetError(e)) setBudgetExhausted(true);
      if (e instanceof ApiError && [401, 403, 404, 409].includes(e.status)) { setPlan(null); setGuiding(false); setProgress(initialProgress()); }
    } }
    finally { if (generation.current === g) setBusy(false); }
  }
  function choose(place: NavPlace) { stopReroute(true); cancelRequest(); setDestination(place); setPlan(null); setPlaces([]); setSelected(0); setGuiding(false); setProgress(initialProgress()); setPicking(false); setOpen(true); setError(budgetExhausted ? navigationBudgetMessage : ''); }
  function search(query: string) {
    if (!tripId || busy || query.trim().length < 3 || query.trim().length > 160) return;
    setPlaces([]); void run(async signal => { const items = await findDestinations(tripId, query, signal, fix); if (!signal.aborted) { setPlaces(items); if (!items.length) setError('Chưa tìm thấy địa điểm phù hợp. Hãy bổ sung quận/thành phố, nhập địa chỉ đầy đủ hoặc chọn trên bản đồ.'); } });
  }
  function calculate() {
    if (!tripId || !destination || busy) return;
    if (budgetExhausted) { setError(navigationBudgetMessage); return; }
    const dest = destination;
    const resumeGuidance = guiding;
    stopReroute();
    if (resumeGuidance) evidence.current = { ...clearRerouteSamples(evidence.current), blockedHere: true };
    void run(async signal => {
      const currentFix = await origin.acquire(signal);
      if (signal.aborted) return;
      let result: NavPlan;
      try {
        result = await calculateNavigation(tripId, currentFix, dest, signal);
      } catch (error) {
        if (signal.aborted || !(error instanceof ApiError) || error.status !== 400 || error.errorCode !== 'NAV_ORIGIN_STALE') throw error;
        if (document.hidden) return;
        // The server rejects stale coordinates before calling the routing provider.
        const freshFix = await origin.acquire(signal, currentFix.timestamp);
        if (signal.aborted) return;
        result = await calculateNavigation(tripId, freshFix, dest, signal);
      }
      if (!signal.aborted) {
        setPlan(result); setSelected(0); setProgress(initialProgress());
        if (resumeGuidance) setOpen(false);
      }
    });
  }
  function start() {
    if (!route) return;
    setProgress(initialProgress()); setGuiding(true); setOpen(false); setError(budgetExhausted ? navigationBudgetMessage : '');
  }
  function clearDestination(keepOpen: boolean) {
    stopReroute(true); cancelRequest(); setDestination(null); setPlan(null); setPlaces([]); setSelected(0); setGuiding(false);
    setProgress(initialProgress()); setOpen(keepOpen); setPicking(false); setError(budgetExhausted ? navigationBudgetMessage : '');
  }
  return { available, open, setOpen, picking, destination, places, plan, selected, route, guiding, progress, quality: quality && progress.recovery === undefined, error, busy, rerouting, waitingOrigin: origin.waiting, budgetExhausted, choose, search, calculate, start, stop: () => clearDestination(false), changeDestination: () => clearDestination(true),
    select: (index: number) => { if (!guiding && plan?.routes[index]) { setSelected(index); setProgress(initialProgress()); } },
    pick: () => { cancelRequest(); setOpen(false); setPicking(true); }, cancelPick: () => setPicking(false),
    close: () => { cancelRequest(); setOpen(false); setPicking(false); },
  };
}
