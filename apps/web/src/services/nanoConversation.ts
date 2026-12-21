import type { NanoInput } from './assistantSpeechInput';

export const NANO_QUESTION_MS = 10_000;
export const NANO_GREETING = 'Nano đây. Bạn muốn hỏi gì?';
export const NANO_FAREWELL = 'Nếu không có gì, chúc bạn đi vui vẻ.';
export type NanoPhase = 'standby' | 'farewell' | 'speaking' | 'question';

type SpokenAnswer = { text: string; expires?: number; isCurrent?: () => boolean };
export interface NanoConversationPort {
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

async function waitForQuestion(port: NanoConversationPort, signal: AbortSignal): Promise<NanoInput> {
  const deadline = performance.now() + NANO_QUESTION_MS;
  port.setPhase('question');
  while (!signal.aborted) {
    const remaining = Math.ceil(deadline - performance.now());
    if (remaining <= 0) return 'silent';
    const input = await port.capture('question', signal, Math.min(remaining, NANO_QUESTION_MS));
    if (input !== 'interrupted' && !(typeof input === 'object' && input.captured) && performance.now() >= deadline) return 'silent';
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
    let heard = await port.say(NANO_GREETING, signal);
    while (heard && !signal.aborted) {
      const next = await waitForQuestion(port, signal);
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
      heard = await port.say(answer.text, signal, answer.expires, answer.isCurrent);
    }
    await wait(250, signal);
  }
  return 'stopped';
}
