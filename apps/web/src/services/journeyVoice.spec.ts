import { afterEach, describe, expect, it, vi } from 'vitest';
import { JourneyVoiceArbiter, localSpeechPort, navigationVoiceCue, readVoicePreference, saveVoicePreference, spokenVietnameseText, type VoiceJob, type VoiceKind } from './journeyVoice';
const tick = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
function setup() {
  const runs: { text: string; kind: VoiceKind; signal: AbortSignal; finish: () => void }[] = [], report = vi.fn();
  const port = { available: () => true, play: vi.fn((text: string, kind: VoiceKind, signal: AbortSignal) => new Promise<void>((resolve, reject) => { runs.push({ text, kind, signal, finish: resolve }); signal.addEventListener('abort', () => reject(Error('Stopped')), { once: true }); })) };
  return { runs, report, arbiter: new JourneyVoiceArbiter(port, report, () => 1000) };
}
const job = (key: string, kind: VoiceKind = 'navigation', text = key, valid = () => true): VoiceJob => ({ key, kind, text, valid, expires: 10000 });
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
describe('one journey audio lane', () => {
  it('preempts assistant speech for navigation and keeps warnings ahead of both', async () => {
    const { arbiter, runs } = setup();
    arbiter.submit(job('assistant', 'assistant')); await tick();
    arbiter.submit(job('direction')); await tick();
    arbiter.submit(job('warning', 'terrain')); await tick();
    expect(runs.map(run => run.kind)).toEqual(['assistant', 'navigation', 'terrain']);
    expect(runs.slice(0, 2).every(run => run.signal.aborted)).toBe(true);
    runs[2].finish(); await tick();
    expect(runs.map(run => run.kind)).toEqual(['assistant', 'navigation', 'terrain', 'navigation']);
    arbiter.close();
  });
  it('interrupts input before playing without blocking navigation or warnings', async () => {
    const { arbiter, runs } = setup();
    const interrupt = vi.fn(() => expect(runs).toHaveLength(0));
    const release = arbiter.listenUntilSpeech(interrupt);
    expect(release).not.toBeNull();
    arbiter.submit(job('warning', 'terrain'));
    expect(interrupt).toHaveBeenCalledOnce();
    await tick();
    expect(runs[0].kind).toBe('terrain');
    expect(arbiter.listenUntilSpeech(interrupt)).toBeNull();
    release?.();
    arbiter.close();
  });
  it('preempts directions for terrain and resumes only the latest valid direction', async () => {
    const { arbiter, runs } = setup(); arbiter.submit(job('nav', 'navigation', '150 mét')); await tick();
    arbiter.submit(job('hazard', 'terrain')); await tick(); expect(runs[0].signal.aborted).toBe(true); expect(runs[1].kind).toBe('terrain');
    arbiter.refreshNavigation(job('nav', 'navigation', '50 mét')); runs[1].finish(); await tick();
    expect(runs.map(v => v.text)).toEqual(['150 mét', 'hazard', '50 mét']); arbiter.close();
  });
  it('mute cancels navigation while terrain remains audible', async () => {
    const { arbiter, runs } = setup(); arbiter.submit(job('hazard', 'terrain')); await tick(); arbiter.submit(job('nav')); arbiter.cancel('navigation');
    expect(runs[0].signal.aborted).toBe(false); runs[0].finish(); await tick(); expect(runs).toHaveLength(1); arbiter.close();
  });
  it('does not replay stale, invalid or closed-session jobs after a warning', async () => {
    const { arbiter, runs } = setup(); let valid = true;
    arbiter.submit(job('hazard', 'terrain')); await tick(); arbiter.submit(job('nav', 'navigation', 'nav', () => valid)); valid = false;
    runs[0].finish(); await tick(); expect(runs).toHaveLength(1); arbiter.close(); expect(arbiter.submit(job('next'))).toBe(false);
  });
  it('deduplicates an active job and stops the active sound on cleanup', async () => {
    const { arbiter, runs } = setup(); arbiter.submit(job('nav')); arbiter.submit(job('nav')); await tick(); expect(runs).toHaveLength(1);
    arbiter.close(); expect(runs[0].signal.aborted).toBe(true);
  });
  it('retains audio failure feedback instead of reporting success', async () => {
    const report = vi.fn(), arbiter = new JourneyVoiceArbiter({ available: () => true, play: async () => { throw Error('Device failed'); } }, report, () => 1000);
    arbiter.submit(job('nav')); await tick(); expect(report.mock.lastCall?.[0]).toBe('error'); arbiter.close();
  });
});
describe('local voice and privacy', () => {
  function speech(local: boolean) {
    const utterances: SpeechSynthesisUtterance[] = [], cancel = vi.fn();
    const synth = { getVoices: () => [{ lang: 'vi-VN', localService: local }], resume: vi.fn(), cancel, speak: (u: SpeechSynthesisUtterance) => utterances.push(u) };
    const port = localSpeechPort(synth as unknown as SpeechSynthesis, text => ({ text }) as SpeechSynthesisUtterance);
    return { port, utterances, cancel };
  }
  it('never selects a cloud-only voice', async () => {
    const p = speech(false); expect(p.port.available()).toBe(false); await expect(p.port.play('Xin chào', 'navigation', new AbortController().signal)).rejects.toThrow(); expect(p.utterances).toHaveLength(0);
  });
  it('pronounces the standalone brand only in the speech payload, leaving instructions unchanged', async () => {
    const text = 'Giọng chỉ dẫn của NovaWay. Rẽ phải vào NovaWayland.';
    const p = speech(true), c = new AbortController();
    const playing = p.port.play(text, 'test', c.signal); const stopped = expect(playing).rejects.toThrow();
    expect(p.utterances[0].text).toBe('Giọng chỉ dẫn của Nô va Uây. Rẽ phải vào NovaWayland.');
    expect(text).toBe('Giọng chỉ dẫn của NovaWay. Rẽ phải vào NovaWayland.');
    expect(spokenVietnameseText('NovaWay, NOVAWAY! MyNovaWay_1 đườngNovaWay')).toBe('Nô va Uây, Nô va Uây! MyNovaWay_1 đườngNovaWay');
    c.abort(); await stopped;
  });
  it('distinguishes warning tone, cancels promptly and bounds a stalled utterance', async () => {
    vi.useFakeTimers(); const p = speech(true), c = new AbortController(); const first = p.port.play('Cảnh báo', 'terrain', c.signal); const rejection = expect(first).rejects.toThrow();
    expect(p.utterances[0].rate).toBe(1.05); c.abort(); await rejection; expect(p.cancel).toHaveBeenCalledTimes(1);
    const stalled = expect(p.port.play('Hướng dẫn', 'navigation', new AbortController().signal)).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(20000); await stalled;
  });
  it('stores only a versioned boolean scoped to an account', () => {
    const data = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => data.set(k, v) });
    expect(readVoicePreference('voice-a')).toBe(false); saveVoicePreference('voice-a', true); expect(readVoicePreference('voice-a')).toBe(true); expect(readVoicePreference('voice-b')).toBe(false);
    expect([...data.values()]).toEqual(['{"version":1,"enabled":true}']);
  });
  it('provides a session fallback if preference storage is unavailable', () => {
    vi.stubGlobal('localStorage', { getItem: () => { throw Error('Blocked'); }, setItem: () => { throw Error('Blocked'); } });
    expect(saveVoicePreference('voice-blocked', true)).toBe(false); expect(readVoicePreference('voice-blocked')).toBe(true);
  });
});
describe('maneuver cues', () => {
  const route = { id: 'route', distance_m: 1000, duration_seconds: 100, polyline: [[10, 106], [10.01, 106]] as [number, number][], steps: [{ offset: 0, action: 'depart', direction: '', instruction: 'Đi tiếp' }, { offset: 1, action: 'arrive', direction: '', instruction: 'Rẽ phải' }] };
  it('changes cue stages near150m and25m, with one identity per stage', () => {
    expect(navigationVoiceCue(route, 0, false)).toBeNull();
    const p = navigationVoiceCue(route, 1000, false); expect(p?.key).toMatch(/:prepare$/); expect(navigationVoiceCue(route, 1010, false)?.key).toBe(p?.key);
    expect(navigationVoiceCue(route, 1100, false)?.key).toMatch(/:near$/); expect(navigationVoiceCue(route, 1110, true)?.key).toMatch(/:arrived$/);
  });
  it('keeps the maneuver and omits repeated street types and the following distance', () => {
    const turn = { offset: 1, action: 'turn', direction: 'left',
      instruction: 'Rẽ trái sang đường đường An Phú Đông, đi thêm 607 mét.' };
    const next = { ...route, steps: [route.steps[0], turn] };
    expect(navigationVoiceCue(next, 1100, false)?.text).toBe('Trong khoảng 10 mét, Rẽ trái sang đường An Phú Đông.');
    expect(navigationVoiceCue({ ...next, steps: [route.steps[0], { ...turn, action: 'continue' }] }, 1100, false)).toBeNull();
  });
});

// RDR-06B: approved QA additions must retain every legacy priority/replay assertion above.
describe('QA Radar arbitration and exclusive welcome lane', () => {
  it.each([
    ['terrain','radar-emergency',true], ['sign-urgent','radar-emergency',true], ['navigation','radar-emergency',true],
    ['terrain','radar-hazard',false], ['sign-urgent','radar-hazard',false], ['sign','radar-hazard',false], ['navigation','radar-hazard',true],
  ] as const)('%s versus incoming %s preempt=%s', async (current,incoming,preempt) => {
    const {arbiter,runs}=setup();arbiter.submit(job('old',current));await tick();arbiter.submit(job('radar',incoming));await tick();
    expect(runs[0].signal.aborted).toBe(preempt);expect(runs).toHaveLength(preempt?2:1);arbiter.close();
  });
  it('keeps the complete approved priority order with no overlap',async()=>{
    const {arbiter,runs}=setup(),release=arbiter.holdExternalAudio();
    for(const kind of ['test','navigation','radar-hazard','sign','sign-urgent','terrain','radar-emergency'] as const)arbiter.submit(job(kind,kind));
    await tick();expect(runs).toHaveLength(0);release();await tick();
    for(let i=0;i<7;i++){expect(runs[i].kind).toBe(['radar-emergency','terrain','sign-urgent','sign','radar-hazard','navigation','test'][i]);runs[i].finish();await tick();}
    arbiter.close();
  });
  it('reports interruption and never completes/replays an interrupted Terrain',async()=>{
    const {arbiter,runs}=setup(),discard=vi.fn(),complete=vi.fn();arbiter.submit({...job('terrain','terrain'),onDiscard:discard,onComplete:complete});await tick();
    arbiter.submit(job('emergency','radar-emergency'));await tick();expect(discard).toHaveBeenCalledWith('PREEMPTED');runs[0].finish();runs[1].finish();await tick();
    expect(complete).not.toHaveBeenCalled();expect(runs).toHaveLength(2);arbiter.close();
  });
  it('old key cancellation and late completion cannot cancel a newer Emergency',async()=>{
    const {arbiter,runs}=setup();arbiter.submit(job('first','radar-emergency'));await tick();arbiter.cancelKey('first');arbiter.submit(job('second','radar-emergency'));await tick();
    arbiter.cancelKey('first');runs[0].finish();await tick();expect(runs[1].signal.aborted).toBe(false);arbiter.close();
  });
  it('checks guarded validity again before invoking the speech port',async()=>{
    const {arbiter,runs}=setup();let valid=true;const discarded=vi.fn();arbiter.submit({...job('radar','radar-emergency','radar',()=>valid),guardLifecycle:true,onDiscard:discarded});valid=false;
    await tick();expect(runs).toHaveLength(0);expect(discarded).toHaveBeenCalledWith('INVALID');arbiter.close();
  });
  it('checks guarded expiry at the exact pre-start boundary',async()=>{
    let now=1000;const play=vi.fn(async()=>{}),discard=vi.fn(),arbiter=new JourneyVoiceArbiter({available:()=>true,play},()=>{},()=>now);
    arbiter.submit({...job('radar','radar-emergency'),expires:1001,guardLifecycle:true,onDiscard:discard});now=1001;await tick();
    expect(play).not.toHaveBeenCalled();expect(discard).toHaveBeenCalledWith('EXPIRED');arbiter.close();
  });
  it('exclusive welcome stops active speech; nested leases and close are safe',async()=>{
    const {arbiter,runs}=setup();arbiter.submit(job('terrain','terrain'));await tick();const release1=arbiter.holdExternalAudio(),release2=arbiter.holdExternalAudio();
    expect(runs[0].signal.aborted).toBe(true);arbiter.submit(job('radar','radar-emergency'));release1();release1();await tick();expect(runs).toHaveLength(1);
    release2();await tick();expect(runs[1].kind).toBe('radar-emergency');const release3=arbiter.holdExternalAudio();arbiter.close();release3();await tick();expect(runs).toHaveLength(2);
  });
  it.each(['terrain','sign-urgent','sign','navigation','radar-hazard','radar-emergency'] as const)('does not start %s over welcome playback',async kind=>{
    const {arbiter,runs}=setup(),release=arbiter.holdExternalAudio();arbiter.submit(job(kind,kind));await tick();expect(runs).toHaveLength(0);release();await tick();expect(runs).toHaveLength(1);arbiter.close();
  });
});
