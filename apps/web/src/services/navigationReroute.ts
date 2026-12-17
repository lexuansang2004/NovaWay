import type { DeviceFix } from './deviceLocation';
import { haversineMeters } from './routeGeometry';

const AUTO_LIMIT = 2;
const COOLDOWN_MS = 60_000;
const RATE_WINDOW_MS = 120_000;
const MAX_SAMPLE_GAP_MS = 8_000;
const MIN_EPISODE_MS = 4_000;

export interface RerouteEvidence {
  first: DeviceFix | null;
  count: number;
  lastTimestamp: number;
  attemptTimes: number[];
  attemptsHere: number;
  blockedHere: boolean;
}

export function newRerouteEvidence(): RerouteEvidence {
  return { first: null, count: 0, lastTimestamp: 0, attemptTimes: [], attemptsHere: 0, blockedHere: false };
}

export function clearRerouteSamples(previous: RerouteEvidence): RerouteEvidence {
  return { ...previous, first: null, count: 0 };
}

export function assessReroute(previous: RerouteEvidence, fix: DeviceFix, outside: boolean): RerouteEvidence {
  if (fix.timestamp <= previous.lastTimestamp) return previous;
  const current = { ...previous, lastTimestamp: fix.timestamp };
  if (!outside) return { ...clearRerouteSamples(current), attemptsHere: 0, blockedHere: false };
  if (!previous.first || fix.timestamp - previous.lastTimestamp > MAX_SAMPLE_GAP_MS) {
    return { ...current, first: fix, count: 1 };
  }
  return { ...current, count: previous.count + 1 };
}

export function canAutoReroute(evidence: RerouteEvidence, fix: DeviceFix, now: number): boolean {
  const { first, count, attemptTimes, blockedHere } = evidence;
  const lastAttempt = attemptTimes.at(-1);
  if (blockedHere || attemptTimes.filter(at => now - at < RATE_WINDOW_MS).length >= AUTO_LIMIT ||
    (lastAttempt !== undefined && now - lastAttempt < COOLDOWN_MS) ||
    !first || fix.timestamp !== evidence.lastTimestamp || count < 3 || fix.timestamp - first.timestamp < MIN_EPISODE_MS) return false;
  const movement = haversineMeters([first.latitude, first.longitude], [fix.latitude, fix.longitude]);
  return movement >= Math.max(25, fix.accuracy + first.accuracy);
}

export function markRerouteRequested(evidence: RerouteEvidence, now: number): RerouteEvidence {
  return {
    ...evidence,
    attemptTimes: [...evidence.attemptTimes.filter(at => now - at < RATE_WINDOW_MS), now],
    attemptsHere: evidence.attemptsHere + 1,
    blockedHere: true,
  };
}

export function allowTransientRerouteRetry(evidence: RerouteEvidence): RerouteEvidence {
  return evidence.attemptsHere === 1 ? { ...clearRerouteSamples(evidence), blockedHere: false } : evidence;
}
