import type { NanoInput } from './assistantSpeechInput';

export const NANO_QUESTION_MS = 10_000;
export const NANO_GREETING = 'Nano đây, bạn cần giúp đỡ gì?';
export const NANO_FAREWELL = 'Nếu không có gì, chúc bạn đi vui vẻ.';
export const NANO_TIP = 'Bạn có thể hỏi còn bao xa.';
export type NanoPhase = 'standby' | 'farewell' | 'speaking' | 'question';

type SpokenAnswer = { text: string; expires?: number; isCurrent?: () => boolean };
export interface NanoConversationPort {
  suggest?: boolean;
  capture(mode: 'wake' | 'question', signal: AbortSignal, milliseconds?: number): Promise<NanoInput>;
  say(text: string, signal: AbortSignal, expires?: number, isCurrent?: () => boolean): Promise<boolean>;
  answer(query: string): SpokenAnswer | Promise<SpokenAnswer>;
  setPhase(phase: NanoPhase): void;
}

function wait(milliseconds: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise(resolve => {
    const finish = () => {
      clearTimeout(timer);
      signal.removeEventListener('abort', finish);
      resolve();
    };
    const timer = setTimeout(finish, milliseconds);
    signal.addEventListener('abort', finish, { once: true });
  });
}

// Keep the turn deadline independent of native decoding and speech callbacks.
async function bounded<T>(ms: number, parent: AbortSignal, work: (signal: AbortSignal) => Promise<T>): Promise<T | null> {
  const local = new AbortController();
  let release!: () => void;
  const timeout = new Promise<null>(resolve => { release = () => { resolve(null); local.abort(); }; });
  const timer = setTimeout(release, ms);
  parent.addEventListener('abort', release, {once:true});
  try { return await Promise.race([work(local.signal), timeout]); }
  finally { clearTimeout(timer); parent.removeEventListener('abort', release); }
}
const normalized = (text:string) => text.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();

async function waitForQuestion(port: NanoConversationPort, signal: AbortSignal,
  lastSpoken: string, hint: boolean): Promise<NanoInput> {
  const deadline = performance.now() + NANO_QUESTION_MS;
  port.setPhase('question');
  while (!signal.aborted) {
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) return 'silent';
    const untilTip = remaining - 6000;
    const duration = hint && untilTip > 0 ? untilTip : Math.min(remaining, NANO_QUESTION_MS);
    const input = await bounded(remaining, signal, child => port.capture('question', child, duration));
    if (signal.aborted || input === 'interrupted') return 'interrupted';
    if (input === null || performance.now() >= deadline) return 'silent';
    if (typeof input === 'object' && [lastSpoken, NANO_TIP, NANO_GREETING].some(s => normalized(input.question) === normalized(s))) {
      await wait(Math.min(150, deadline - performance.now()),signal);
      continue;
    }
    const left = deadline - performance.now();
    if (hint && input === 'silent' && left <= 6000 && left > 3000) {
      hint = false;
      port.setPhase('speaking');
      const played = await bounded(2200, signal, child => port.say(NANO_TIP, child, Date.now()+2200));
      if (played === false || signal.aborted) return 'interrupted';
      port.setPhase('question');
      continue;
    }
    if (input !== 'silent' && input !== 'busy') return input;
    // iOS sometimes closes a silent task early. Keep the rest of the same window.
    const waitMs = Math.min(250, deadline - performance.now());
    if (waitMs <= 0) return 'silent';
    await wait(waitMs, signal);
  }
  return 'interrupted';
}

export async function runNanoConversation(port: NanoConversationPort, signal: AbortSignal): Promise<'stopped' | 'unavailable'> {
  while (!signal.aborted) {
    port.setPhase('standby');
    const wake = await port.capture('wake', signal);
    if (signal.aborted) break;
    if (wake === 'unavailable') return 'unavailable';
    if (wake !== 'wake') { await wait(250, signal); continue; }

    port.setPhase('speaking');
    let lastSpoken = NANO_GREETING;
    let answers = 0;
    let heard = await port.say(NANO_GREETING, signal);
    while (heard && !signal.aborted) {
      const next = await waitForQuestion(port, signal, lastSpoken, answers === 1 && port.suggest === true);
      if (signal.aborted || next === 'interrupted') break;
      if (next === 'unavailable') return 'unavailable';
      if (next === 'silent') {
        port.setPhase('farewell');
        await port.say(NANO_FAREWELL, signal);
        break;
      }
      if (typeof next !== 'object') break;
      port.setPhase('speaking');
      const answer = await port.answer(next.question);
      if (signal.aborted || (answer.isCurrent && !answer.isCurrent())) break;
      lastSpoken = answer.text;
      answers++;
      heard = await port.say(answer.text, signal, answer.expires, answer.isCurrent);
    }
    await wait(250, signal);
  }
  return 'stopped';
}
