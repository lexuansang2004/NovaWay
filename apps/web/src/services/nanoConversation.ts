import type { NanoInput } from './assistantSpeechInput';

export const NANO_QUESTION_MS = 10_000;
export const NANO_GREETING = 'Nano đây, bạn cần giúp đỡ gì?';
export const NANO_FAREWELL = 'Nếu không có gì, chúc bạn đi vui vẻ.';
export const NANO_TIP = 'Bạn có thể hỏi còn bao xa.';
export type NanoPhase = 'standby' | 'farewell' | 'speaking' | 'question' | 'decoding' | 'waiting';

type SpokenAnswer = { text: string; expires?: number; isCurrent?: () => boolean };
export interface NanoConversationPort {
  suggest?: boolean;
  localDecode?: boolean;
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
    // Build 8 stops its mic at duration, then Whisper may take up to 11 seconds.
    // Only a confirmed capture from this same operation may cross the deadline.
    const decode = port.localDecode === true;
    const notice = decode ? setTimeout(() => {
      if (!signal.aborted) port.setPhase('decoding');
    }, duration) : undefined;
    const input = await bounded(decode ? duration + 11500 : remaining, signal,
      child => port.capture('question', child, duration)).finally(() => clearTimeout(notice));
    if (signal.aborted) return 'interrupted';
    if (input === 'unavailable') return input;
    if (input === null || (performance.now() >= deadline &&
      !(decode && typeof input === 'object' && input.captured === true))) return 'silent';
    if (input === 'interrupted' || input === 'busy' || input === 'retry') {
      port.setPhase('waiting');
      await wait(Math.min(250, deadline - performance.now()), signal);
      continue;
    }
    if (typeof input === 'object' && [lastSpoken, NANO_TIP, NANO_GREETING].some(s => normalized(input.question) === normalized(s))) {
      await wait(Math.min(150, deadline - performance.now()),signal);
      continue;
    }
    const left = deadline - performance.now();
    if (hint && input === 'silent' && left <= 6000 && left > 3000) {
      hint = false;
      port.setPhase('speaking');
      await bounded(2200, signal, child => port.say(NANO_TIP, child, Date.now()+2200));
      if (signal.aborted) return 'interrupted';
      port.setPhase('question');
      continue;
    }
    if (input !== 'silent') return input;
    // iOS sometimes closes a silent task early. Keep the rest of the same window.
    const waitMs = Math.min(250, deadline - performance.now());
    if (waitMs <= 0) return 'silent';
    await wait(waitMs, signal);
  }
  return 'interrupted';
}

export async function runNanoConversation(port: NanoConversationPort, signal: AbortSignal): Promise<'stopped' | 'unavailable'> {
  let attempts = 0;
  while (!signal.aborted) {
    port.setPhase('standby');
    const wake = await port.capture('wake', signal);
    if (signal.aborted) break;
    if (wake === 'retry') {
      if (++attempts > 2) return 'unavailable';
      port.setPhase('waiting');
      await wait(500, signal);
      continue;
    }
    attempts = 0;
    if (wake === 'unavailable') return 'unavailable';
    if (wake !== 'wake') { await wait(250, signal); continue; }

    port.setPhase('speaking');
    let lastSpoken = NANO_GREETING;
    let answers = 0;
    await port.say(NANO_GREETING, signal);
    while (!signal.aborted) {
      const next = await waitForQuestion(port, signal, lastSpoken, answers === 1 && port.suggest === true);
      if (signal.aborted || next === 'interrupted') break;
      if (next === 'unavailable') return 'unavailable';
      if (next === 'silent') {
        port.setPhase('farewell');
        await port.say(NANO_FAREWELL, signal);
        break;
      }
      if (typeof next !== 'object') break;
      port.setPhase('decoding');
      const answer = await port.answer(next.question);
      if (signal.aborted) break;
      if (answer.isCurrent && !answer.isCurrent()) {
        port.setPhase('speaking');
        lastSpoken = 'Tuyến vừa thay đổi. Bạn hỏi lại giúp mình nhé.';
        await port.say(lastSpoken, signal);
        continue;
      }
      port.setPhase('speaking');
      lastSpoken = answer.text;
      answers++;
      await port.say(answer.text, signal, answer.expires, answer.isCurrent);
    }
    await wait(250, signal);
  }
  return 'stopped';
}
