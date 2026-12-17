import { describe, expect, it } from 'vitest';
import { allowTransientRerouteRetry, assessReroute, canAutoReroute, clearRerouteSamples, markRerouteRequested, newRerouteEvidence } from './navigationReroute';

const sample = (timestamp: number, latitude: number, accuracy = 8) => ({ latitude, longitude: 106.7, accuracy, timestamp });
const episode = (start: number) => [sample(start, 10.77), sample(start + 2000, 10.77013), sample(start + 4000, 10.77028)];
const record = (first = newRerouteEvidence(), fixes = episode(1000)) =>
  fixes.reduce((state, fix) => assessReroute(state, fix, true), first);

describe('auto reroute evidence', () => {
  it('requires three distinct fixes, movement beyond GPS uncertainty and four seconds', () => {
    const [a, b, c] = episode(1000);
    expect(canAutoReroute(record(undefined, [a, b, b]), b, b.timestamp)).toBe(false);
    const jitter = sample(5100, 10.77004);
    expect(canAutoReroute(record(undefined, [a, b, jitter]), jitter, jitter.timestamp)).toBe(false);
    expect(canAutoReroute(record(undefined, [a, b, c]), c, c.timestamp)).toBe(true);
    const uncertain = episode(1000).map(fix => ({ ...fix, accuracy: 30 }));
    expect(canAutoReroute(record(undefined, uncertain), uncertain[2], uncertain[2].timestamp)).toBe(false);
  });

  it('starts evidence again when a sample is unusable or follows a gap', () => {
    const [a, b, c] = episode(1000);
    const gapped = sample(c.timestamp + 9000, c.latitude);
    expect(record(undefined, [a, b, gapped]).count).toBe(1);
    expect(record(clearRerouteSamples(record(undefined, [a, b])), [c]).count).toBe(1);
  });

  it('keeps one attempt per deviation and expires past attempts for later deviations', () => {
    const first = markRerouteRequested(record(), 5000);
    const sameEpisode = episode(70_000);
    expect(canAutoReroute(record(first, sameEpisode), sameEpisode[2], 74_000)).toBe(false);
    const back = assessReroute(first, sample(10_000,10.77), false);
    const tooSoon = episode(20_000);
    expect(canAutoReroute(record(back, tooSoon), tooSoon[2], 24_000)).toBe(false);
    const second = record(back, sameEpisode);
    expect(canAutoReroute(second, sameEpisode[2], 74_000)).toBe(true);
    const resetAgain = assessReroute(markRerouteRequested(second, 74_000), sample(100_000, 10.77), false);
    const third = episode(140_000);
    expect(canAutoReroute(record(resetAgain, third), third[2], 144_000)).toBe(true);
  });

  it('retries a transient failure once after cooldown and fresh fixes', () => {
    const first = markRerouteRequested(record(), 5000);
    const retry = allowTransientRerouteRetry(first);
    const fresh = episode(65_000);
    expect(canAutoReroute(retry, fresh[2], 69_000)).toBe(false);
    expect(canAutoReroute(record(retry, fresh), fresh[2], 69_000)).toBe(true);
    const second = markRerouteRequested(record(retry, fresh), 69_000);
    const later = episode(140_000);
    expect(canAutoReroute(record(allowTransientRerouteRetry(second), later), later[2], 144_000)).toBe(false);
  });
});
