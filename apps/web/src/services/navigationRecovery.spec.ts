import { describe, expect, it } from 'vitest';
import { advanceNavigation, initialProgress, pauseNavigation } from './navigationProgress';
import { assessReroute, canAutoReroute, newRerouteEvidence } from './navigationReroute';
import { navigationGuidance } from './navigationPresentation';

const line: [number, number][] = [[0, 0], [0.005, 0]];
const fix = (m: number, timestamp: number, east = 0) =>
  ({ latitude: m / 111195, longitude: east / 111195, accuracy: 5, timestamp });
const start = advanceNavigation(line, fix(50, 1000), initialProgress());
const first = advanceNavigation(line, fix(200, 16000), start);

describe('GPS recovery', () => {
  it('holds progress after a gap and resumes at the second consistent sample', () => {
    expect(first.meters).toBe(start.meters);
    expect(navigationGuidance({ guiding: true, quality: false, progress: first,
      route: { id: 'test', polyline: line, steps: [], duration_seconds: 56, distance_m: 556 } })?.state).toBe('waiting');
    const next = advanceNavigation(line, fix(210, 17000), first);
    expect(next.meters).toBeCloseTo(210, 2);
    expect(next.recovery).toBeUndefined();
  });
  it('discards a single false fix at the destination', () => {
    const spike = advanceNavigation(line, fix(555, 16000), start);
    const back = advanceNavigation(line, fix(210, 17000), spike);
    expect(back.meters).toBe(start.meters);
    expect(back.nearEnd).toBe(0);
    expect(advanceNavigation(line, fix(220, 18000), back).meters).toBeCloseTo(220, 2);
  });
  it('does not starve on frequent fixes or accept older fixes', () => {
    for (const t of [15999, 16000, 16100, 16649]) expect(advanceNavigation(line, fix(203, t), first)).toBe(first);
    expect(advanceNavigation(line, fix(206, 16650), first).recovery).toBeUndefined();
  });
  it('restarts after another loss and resets arrival evidence', () => {
    expect(advanceNavigation(line, fix(200, 17000), pauseNavigation(first)).recovery).toBeTruthy();
    expect(advanceNavigation(line, fix(200, 25000), first).recovery).toBeTruthy();
    const near = { ...start, meters: 550, nearEnd: 1 };
    const p = advanceNavigation(line, fix(552, 16000), near);
    expect(advanceNavigation(line, fix(555, 17000), p).arrived).toBe(false);
  });
  it('still permits a genuine sustained deviation', () => {
    let p = start, evidence = newRerouteEvidence();
    const requests: number[] = [];
    for (const t of [16000, 18000, 20000, 22000]) {
      const sample = fix(t / 100, t, 80);
      p = advanceNavigation(line, sample, p);
      if (p.recovery !== undefined) continue;
      evidence = assessReroute(evidence, sample, p.outside > 0);
      if (canAutoReroute(evidence, sample, t)) requests.push(t);
    }
    expect(requests).toEqual([22000]);
  });
  it('preserves continuous progress through the eight-second boundary', () => {
    expect(advanceNavigation(line, fix(130, 9000), start).meters).toBeCloseTo(130, 2);
  });
});
