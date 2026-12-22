import { NanoVoice } from './nanoVoice';
import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { TerrainDemoCue } from './journeySafety';
import type { useJourneyNavigation } from './useJourneyNavigation';
import { JourneyVoiceArbiter, localSpeechPort, navigationVoiceCue, readVoicePreference, saveVoicePreference, spokenNavigationDistance, terrainVoiceText, voicePreferenceKey, type TerrainVoiceSource } from './journeyVoice';
import { journeyIsVisible, observeJourneyVisibility } from './journeyVisibility';
import { TrafficSignVoiceAlert } from './trafficSignVoice';
import { journeySignCodes, parseSafetyVoicePreference, readSafetyVoicePreference, safetyVoicePreferenceKey, saveSafetyVoicePreference } from './journeySafety';
import type { useJourneySafety } from './useJourneySafety';
import type { MotionSample } from './deviceMotion';
import { usableOrigin } from './journeyNavigation';
import { navDuration, navigationGuidance } from './navigationPresentation';
import { JourneyRadarSourceContext, radarQaAllowed } from '@/components/journey/JourneyRadarHud';
import { RadarVoiceAdapter } from './radarVoice';
import { RoadCameraVoice, type RoadCameraWarning } from './roadCameraWarning';
import { RoadCameraTone } from './roadCameraTone';

type Navigation = ReturnType<typeof useJourneyNavigation>;

function summaryHasCurrentPosition(nav: Navigation, sample: MotionSample | null) {
  return !!sample && !sample.discontinuity && nav.quality &&
    nav.progress.outside === 0 && !nav.progress.rejoining && !nav.progress.arrived && !nav.busy && !nav.rerouting &&
    usableOrigin(sample.fix, Date.now(), 50, 15_000);
}

export function useJourneyVoice(user: string, tripId: string | undefined, nav: Navigation, terrain: TerrainVoiceSource, safety: ReturnType<typeof useJourneySafety>, sample: MotionSample|null, terrainDemo: TerrainDemoCue | null = null) {
  const radarSource = useContext(JourneyRadarSourceContext);
  const radarController = useRef<RadarVoiceAdapter | null>(null);
  const cameraVoice = useRef<RoadCameraVoice | null>(null);
  const cameraTone = useRef<RoadCameraTone | null>(null);
  const welcomeHolds = useRef(new Map<symbol, { owner: JourneyVoiceArbiter; release: () => void } | null>());
  const radarLatest = useRef(radarSource); radarLatest.current = radarSource;
  const [enabled, setEnabled] = useState(() => readVoicePreference(user)), [available, setAvailable] = useState(false);
  const [status, setStatus] = useState<'speaking' | 'ready' | 'unavailable' | 'error'>('ready'), [saved, setSaved] = useState(true);
  const controller = useRef<JourneyVoiceArbiter | null>(null), cues = useRef(new Set<string>());
  const natural = useRef<NanoVoice | null>(null);
  const unlockNano = useCallback(() => natural.current?.enable(), []);
  const assistantSequence = useRef(0);
  const lastSummary = useRef<{ user: string; tripId: string; route: NonNullable<Navigation['route']> } | null>(null);
  const [safetyPreference,setSafetyPreference]=useState(()=>readSafetyVoicePreference(user)),[safetySaved,setSafetySaved]=useState(true);
  const signController=useRef<TrafficSignVoiceAlert|null>(null);
  const demoJob = useRef<{ owner: JourneyVoiceArbiter; key: string } | null>(null);
  const demoHistory = useRef({ user, tripId, accepted: new Set<string>() });
  const latest = useRef({ enabled, tripId, nav, safety, sample, safetyPreference }); latest.current = { enabled, tripId, nav, safety, sample, safetyPreference };
  const cue = navigationCue();
  function navigationCue() {
    if (!nav.route || !nav.guiding || !nav.quality) return null;
    if (nav.progress.outside >= 3) return { key: nav.route.id + ':off-route', text: 'Bạn đã lệch tuyến.' };
    if (nav.busy || nav.rerouting) return null;
    return navigationVoiceCue(nav.route, nav.progress.meters, nav.progress.arrived);
  }
  const cueRef = useRef(cue); cueRef.current = cue;
  useEffect(() => {
    setEnabled(readVoicePreference(user)); setSafetyPreference(readSafetyVoicePreference(user)); setStatus('ready'); cues.current.clear();
    if (!tripId) { setAvailable(false); return; }
    const synth = window.speechSynthesis;
    const speech = synth ? localSpeechPort(synth) : null;
    const voice = new NanoVoice();
    natural.current = voice;
    const tone = new RoadCameraTone();
    cameraTone.current = tone;
    const arbiter = new JourneyVoiceArbiter({
      available: kind => kind === 'camera-tone' ? tone.available() : !!speech?.available(),
      play: async (text, kind, signal, onStart) => {
        if (kind === 'camera-tone') return tone.play(signal, onStart);
        if ((kind === 'nano' || kind === 'assistant') && await voice.play(text, signal, onStart)) return;
        if (signal.aborted || !speech) throw Error('Voice unavailable');
        return speech.play(text, kind, signal, onStart);
      },
    }, setStatus, Date.now, event => radarController.current?.observe(event));
    const radar = new RadarVoiceAdapter(arbiter, undefined, radarFrame); radarController.current = radar;
    const camera = new RoadCameraVoice(arbiter, () =>
      latest.current.safetyPreference.enabled && latest.current.tripId === tripId && journeyIsVisible());
    cameraVoice.current = camera;
    controller.current = arbiter;
    const welcomeLeases = welcomeHolds.current;
    for (const token of welcomeLeases.keys()) welcomeLeases.set(token, { owner: arbiter, release: arbiter.holdExternalAudio() });
    const signs=new TrafficSignVoiceAlert(arbiter,()=>{});signController.current=signs;
    const voiceChange = () => setAvailable(!!speech?.available()); voiceChange(); synth?.addEventListener('voiceschanged', voiceChange);
    const storage = (e: StorageEvent) => { if (e.key === safetyVoicePreferenceKey(user)) setSafetyPreference(parseSafetyVoicePreference(e.newValue)); if (e.key === voicePreferenceKey(user)) { try { const v = e.newValue ? JSON.parse(e.newValue) : null; setEnabled(v?.version === 1 && v.enabled === true); } catch { setEnabled(false); } } };
    window.addEventListener('storage', storage);
    const visibility = observeJourneyVisibility(() => { if (!journeyIsVisible()) { camera.update(null); arbiter.cancel('navigation'); arbiter.cancel('terrain'); arbiter.cancel('sign-urgent'); arbiter.cancel('sign'); arbiter.cancel('test'); arbiter.cancel('assistant'); arbiter.cancel('assistant-summary'); radarController.current?.update(radarFrame()); } });
    const warnings = new Set<string>();
    const releaseTerrain = terrain.subscribe(event => {
      if (!latest.current.safetyPreference.enabled || event.tripId !== tripId || !Object.hasOwn(terrainVoiceText, event.kind) || typeof event.id !== 'string' || event.id.length > 200 || warnings.has(event.id) || !Number.isFinite(event.expires) || event.expires <= Date.now() || !journeyIsVisible()) return;
      if (arbiter.submit({ key: 'terrain:' + event.id, kind: 'terrain', text: terrainVoiceText[event.kind], expires: Math.min(event.expires, Date.now() + 15000), valid: () => latest.current.safetyPreference.enabled && latest.current.tripId === tripId && journeyIsVisible() })) warnings.add(event.id);
      if (warnings.size > 100) warnings.delete(warnings.values().next().value!);
    });
    return () => { radar.close(); if(radarController.current===radar)radarController.current=null; signs.close();if(signController.current===signs)signController.current=null; arbiter.close(); voice.close(); natural.current = null; tone.close(); if(cameraTone.current===tone)cameraTone.current=null; if(cameraVoice.current===camera)cameraVoice.current=null; for(const [token,hold] of welcomeLeases)if(hold?.owner===arbiter){hold.release();welcomeLeases.set(token,null);} if (controller.current === arbiter) controller.current = null; releaseTerrain(); visibility(); synth?.removeEventListener('voiceschanged', voiceChange); window.removeEventListener('storage', storage); };
  }, [user, tripId, terrain]);
  useLayoutEffect(() => {
    if (!safetyPreference.enabled) cameraVoice.current?.update(null);
  }, [safetyPreference.enabled]);
  function radarFrame() {
    return { source: radarLatest.current, tripId: latest.current.tripId, safetyEnabled: latest.current.safetyPreference.enabled,
      visible: journeyIsVisible(), runtime: { protocol: location.protocol, hostname: location.hostname, pathname: location.pathname,
        api: import.meta.env.VITE_API_BASE_URL, key: import.meta.env.VITE_HERE_API_KEY, navigation: import.meta.env.VITE_LOCAL_NAVIGATION_ENABLED } };
  }
  useEffect(() => { radarController.current?.update(radarFrame()); }, [radarSource, safetyPreference.enabled, user, tripId]);
  useEffect(() => {
    const bridge = radarSource?.voice;
    bridge?.registerWelcomeHold?.(() => holdWelcome() ?? (() => {}));
    return () => bridge?.registerWelcomeHold?.(null);
  }, [radarSource?.voice, user, tripId]);
  useEffect(() => { cues.current.clear(); controller.current?.cancel('navigation');controller.current?.cancel('sign-urgent');controller.current?.cancel('sign'); }, [nav.route]);
  useEffect(()=>{
    const codes=journeySignCodes(safety.result),current=latest.current;
    const usable=()=>{const value=latest.current,m=value.sample;return value.safetyPreference.enabled&&value.tripId===tripId&&value.safety.context===safety.context&&value.safety.result.status==='ready'&&!!m&&!m.discontinuity&&m.speedKmh!==null&&Date.now()-m.fix.timestamp<=15000&&m.fix.timestamp<=Date.now()+1000&&journeyIsVisible();};
    if(!usable()){controller.current?.cancel('sign-urgent');controller.current?.cancel('sign');if(!safetyPreference.enabled)controller.current?.cancel('terrain');return;}
    if(!codes.length){controller.current?.cancel('sign-urgent');controller.current?.cancel('sign');return;}
    const turn=safety.snapshot?.turnSignal;
    signController.current?.process({signs:codes,speed:current.sample!.speedKmh!,turn_signal:turn==='left'||turn==='right'?turn:'none',mode:safetyPreference.mode},{prefix:'Phía trước có biển báo, hãy chú ý quan sát. ',valid:selected=>usable()&&selected.every(code=>journeySignCodes(latest.current.safety.result).includes(code))});
  },[safety.result,safety.context,safety.snapshot,sample,safetyPreference,available,tripId]);
  useEffect(() => {
    if (!enabled || !cue || !journeyIsVisible()) { controller.current?.cancel('navigation'); return; }
    if (!controller.current) return;
    const job = { key: cue.key, kind: 'navigation' as const, text: cue.text, expires: Date.now() + 12000,
      valid: () => latest.current.enabled && latest.current.tripId === tripId && cueRef.current?.key === cue.key && cueRef.current?.text === cue.text && journeyIsVisible() };
    if (cues.current.has(cue.key)) { controller.current.refreshNavigation(job); return; }
    const accepted = controller.current.submit(job);
    if (accepted) cues.current.add(cue.key);
  }, [cue, enabled, available, tripId]);
  useEffect(() => {
    const owner = controller.current;
    const route = nav.route;
    if (!tripId || !route || !nav.guiding) {
      lastSummary.current = null;
      owner?.cancel('assistant-summary');
      return;
    }
    const previous = lastSummary.current;
    const sameTrip = previous?.user === user && previous.tripId === tripId;
    if (!enabled || !journeyIsVisible() || !summaryHasCurrentPosition(nav, sample)) {
      owner?.cancel('assistant-summary');
      return;
    }
    if (sameTrip && previous.route === route) return;
    owner?.cancel('assistant-summary');
    if (!owner || !available || nav.progress.timestamp !== sample?.fix.timestamp) return;
    const detail = navigationGuidance(nav);
    if (detail?.state !== 'ready' || detail.remainingMeters == null || detail.remainingSeconds == null ||
      detail.remainingMeters < 30 || detail.remainingSeconds <= 0) return;
    const prefix = sameTrip ? 'Đã cập nhật tuyến.' : 'Bắt đầu chỉ đường.';
    const text = `${prefix} Còn khoảng ${spokenNavigationDistance(detail.remainingMeters)}, dự kiến ${navDuration(detail.remainingSeconds)}.`;
    if (owner.submit({
      key: 'assistant-summary:' + ++assistantSequence.current, kind: 'assistant-summary', text,
      expires: Date.now() + 12_000, guardLifecycle: true,
      valid: () => {
        const current = latest.current;
        return current.enabled && current.tripId === tripId && current.nav.route === route && current.nav.guiding &&
          summaryHasCurrentPosition(current.nav, current.sample) && journeyIsVisible();
      },
    })) lastSummary.current = { user, tripId, route };
  }, [nav, sample, available, enabled, tripId, user]);
  function stopTerrainDemo() {
    const previous = demoJob.current;
    demoJob.current = null;
    previous?.owner.cancelKey(previous.key);
  }
  useLayoutEffect(() => {
    const ledger = demoHistory.current;
    if (ledger.user !== user || ledger.tripId !== tripId) {
      stopTerrainDemo();
      demoHistory.current = { user, tripId, accepted: new Set() };
    }
    if (!terrainDemo?.valid() || !safetyPreference.enabled) stopTerrainDemo();
  }, [terrainDemo, safetyPreference.enabled, user, tripId]);
  useEffect(() => {
    const owner = controller.current;
    if (!owner || !terrainDemo || !available || !safetyPreference.enabled || !terrainDemo.valid()) return;
    const accepted = demoHistory.current.accepted;
    if (accepted.has(terrainDemo.id)) return;
    if (owner.submit({
      key: terrainDemo.key,
      kind: 'terrain',
      text: 'Mô phỏng địa hình. Phía trước có ổ gà mẫu.',
      expires: terrainDemo.expires,
      valid: () => latest.current.tripId === tripId && latest.current.safetyPreference.enabled && terrainDemo.valid(),
      guardLifecycle: true,
    })) {
      accepted.add(terrainDemo.id);
      demoJob.current = { owner, key: terrainDemo.key };
    }
  }, [terrainDemo, available, safetyPreference.enabled, user, tripId]);

  function testVoice() {
    window.speechSynthesis?.resume();
    controller.current?.submit({ key: 'test:' + Date.now(), kind: 'test', text: 'Đây là giọng chỉ dẫn tuyến đường của NovaWay.', expires: Date.now() + 20000, valid: () => latest.current.tripId === tripId && journeyIsVisible() });
  }
  function change(value: boolean) {
    setEnabled(value); latest.current.enabled = value; setSaved(saveVoicePreference(user, value));
    if (!value) { controller.current?.cancel('navigation'); controller.current?.cancel('test'); controller.current?.cancel('assistant'); controller.current?.cancel('assistant-summary'); }
    else { cues.current.clear(); testVoice(); }
  }
  function changeSafety(value:boolean,mode=safetyPreference.mode){
    const p={version:1 as const,enabled:value,mode};setSafetyPreference(p);latest.current.safetyPreference=p;setSafetySaved(saveSafetyVoicePreference(user,value,mode));window.speechSynthesis?.resume();
    if(!value){cameraVoice.current?.update(null);radarController.current?.update(radarFrame());controller.current?.cancel('terrain');controller.current?.cancel('sign-urgent');controller.current?.cancel('sign');}
  }
  function holdWelcome() {
    // Reserve before a trip/arbiter exists, so opting into Radar during a greeting cannot overlap it.
    if (!radarQaAllowed(radarFrame().runtime)) return null;
    const token = Symbol('qa-welcome'), owner = controller.current;
    welcomeHolds.current.set(token, owner ? { owner, release: owner.holdExternalAudio() } : null);
    return () => { welcomeHolds.current.get(token)?.release(); welcomeHolds.current.delete(token); };
  }
  const speakAssistant = useCallback((text: string, deadline: number, isCurrent: () => boolean) => {
    const current = latest.current.tripId;
    if (!current || !latest.current.enabled || text.trim().split(/\s+/).length >= 25) return false;
    natural.current?.enable();
    window.speechSynthesis?.resume();
    return controller.current?.submit({
      key: 'assistant:' + ++assistantSequence.current, kind: 'assistant', text, guardLifecycle: true,
      expires: Math.min(deadline, Date.now() + 5000),
      valid: () => latest.current.enabled && latest.current.tripId === current && isCurrent() && journeyIsVisible(),
    }) ?? false;
  }, []);
  const cancelAssistant = useCallback(() => controller.current?.cancel('assistant'), []);
  const speakNano = useCallback((text: string, signal: AbortSignal, deadline = Infinity, isCurrent: () => boolean = () => true) => {
    const owner = controller.current;
    const trip = latest.current.tripId;
    return new Promise<boolean>(resolve => {
      if (!owner || !trip || signal.aborted) { resolve(false); return; }
      const key = 'nano:' + ++assistantSequence.current;
      function finish(completed: boolean) {
        signal.removeEventListener('abort', abort);
        resolve(completed);
      }
      function abort() { owner?.cancelKey(key); finish(false); }
      signal.addEventListener('abort', abort, { once: true });
      window.speechSynthesis?.resume();
      const submitted = owner.submit({ key, kind: 'nano', text, guardLifecycle: true,
        expires: Math.min(deadline, Date.now() + 12_000),
        valid: () => latest.current.tripId === trip && !document.hidden && !signal.aborted && isCurrent(),
        // The arbiter releases its audio lane in a microtask after onComplete.
        onComplete: () => { setTimeout(() => finish(true), 0); },
        onError: () => finish(false), onDiscard: () => finish(false) });
      if (!submitted) finish(false);
    });
  }, []);
  const interruptAssistantInput = useCallback(() => controller.current?.interruptVoiceInput(), []);
  const listenAssistant = useCallback((interrupt: () => void) =>
    !document.hidden && !window.speechSynthesis?.speaking ? controller.current?.listenUntilSpeech(interrupt) ?? null : null, []);
  const updateCameraWarning = useCallback((warning: RoadCameraWarning | null) => cameraVoice.current?.update(warning), []);
  const activateCameraTone = useCallback(() => cameraTone.current?.activate(), []);
  return { holdWelcome, enabled, available, status, saved, change, testVoice, stopTerrainDemo, safetyEnabled:safetyPreference.enabled,safetyMode:safetyPreference.mode,safetySaved,changeSafety,
    unlockNano, speakAssistant, cancelAssistant, speakNano, interruptAssistantInput, listenAssistant, updateCameraWarning, activateCameraTone };
}
