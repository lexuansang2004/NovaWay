import { parseDrivingIntent } from './drivingAssistant';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { NanoInput } from './assistantSpeechInput';
import { NANO_TIP, NANO_FAREWELL, NANO_GREETING, runNanoConversation, type NanoConversationPort } from './nanoConversation';

type Say = NanoConversationPort['say'];
type Capture = NanoConversationPort['capture'];
function deferred<T>() {
  let finish!: (value: T) => void;
  const promise = new Promise<T>(resolve => { finish = resolve; });
  return { promise, finish };
}

describe('Nano conversation', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('opens 10 seconds only after each utterance ends, resets for two answers and returns to wake after silence', async () => {
    const stop = new AbortController();
    const greeting = deferred<boolean>();
    const firstAnswer = deferred<boolean>();
    const secondAnswer = deferred<boolean>();
    const farewell = deferred<boolean>();
    const standby = deferred<NanoInput>();
    const capture = vi.fn<Capture>()
      .mockResolvedValueOnce('wake')
      .mockResolvedValueOnce({ question: 'Xe đang dùng?' })
      .mockResolvedValueOnce({ question: 'Còn bao xa?' })
      .mockImplementationOnce((_mode, _signal, ms) => new Promise(resolve => setTimeout(() => resolve('silent'), ms)))
      .mockReturnValueOnce(standby.promise);
    const say = vi.fn<Say>().mockReturnValueOnce(greeting.promise).mockReturnValueOnce(firstAnswer.promise)
      .mockReturnValueOnce(secondAnswer.promise).mockReturnValueOnce(farewell.promise);
    const phases = vi.fn();
    const run = runNanoConversation({ capture, say, setPhase: phases, answer: q => ({ text: q.startsWith('Xe') ? 'Xe máy.' : 'Còn 2 km.' }) }, stop.signal);

    await vi.advanceTimersByTimeAsync(15_000);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(say.mock.calls.map(call => call[0])).toEqual([NANO_GREETING]);
    greeting.finish(true);
    await vi.advanceTimersByTimeAsync(9_000);
    expect(capture.mock.calls.map(([mode, , ms]) => [mode, ms])).toEqual([['wake', undefined], ['question', 10_000]]);
    expect(say.mock.calls.map(call => call[0])).toEqual([NANO_GREETING, 'Xe máy.']);
    firstAnswer.finish(true);
    await vi.advanceTimersByTimeAsync(15_000);
    expect(say.mock.calls.map(call => call[0])).toEqual([NANO_GREETING, 'Xe máy.', 'Còn 2 km.']);
    expect(capture.mock.calls[2][2]).toBe(10_000);
    secondAnswer.finish(true);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(capture.mock.calls[3][2]).toBe(10_000);
    expect(say).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    expect(say.mock.calls[3][0]).toBe(NANO_FAREWELL);
    expect(capture).toHaveBeenCalledTimes(4);
    farewell.finish(true);
    await vi.advanceTimersByTimeAsync(250);
    expect(capture.mock.calls[4][0]).toBe('wake');
    expect(phases).toHaveBeenLastCalledWith('standby');
    stop.abort(); standby.finish('interrupted');
    await expect(run).resolves.toBe('stopped');
  });

  it('keeps the original deadline after a short silent native task', async () => {
    const stop = new AbortController();
    const capture = vi.fn<Capture>().mockResolvedValueOnce('wake').mockResolvedValueOnce('silent')
      .mockImplementationOnce((_mode, _signal, ms) => new Promise(resolve => setTimeout(() => resolve('silent'), ms)));
    const say = vi.fn<Say>().mockImplementation(async text => { if (text === NANO_FAREWELL) stop.abort(); return true; });
    const run = runNanoConversation({ capture, say, setPhase: vi.fn(), answer: vi.fn() }, stop.signal);
    await vi.advanceTimersByTimeAsync(9_999);
    expect(capture.mock.calls[2][2]).toBe(9_750);
    expect(say).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(run).resolves.toBe('stopped');
    expect(say.mock.calls[1][0]).toBe(NANO_FAREWELL);
  });

  it('drops a late question after cancellation', async () => {
    const stop = new AbortController();
    const pending = deferred<NanoInput>();
    const capture = vi.fn<Capture>().mockResolvedValueOnce('wake').mockReturnValueOnce(pending.promise);
    const answer = vi.fn();
    const say = vi.fn<Say>().mockResolvedValue(true);
    const run = runNanoConversation({ capture, say, setPhase: vi.fn(), answer }, stop.signal);
    await vi.advanceTimersByTimeAsync(0);
    stop.abort(); pending.finish({ question: 'Xe đang dùng?' });
    await expect(run).resolves.toBe('stopped');
    expect(answer).not.toHaveBeenCalled();
    expect(say).toHaveBeenCalledTimes(1);
  });

  it('retries an interrupted question inside the same listening window', async () => {
    const stop = new AbortController();
    const capture = vi.fn<Capture>().mockResolvedValueOnce('wake').mockResolvedValueOnce('interrupted').mockResolvedValueOnce('unavailable');
    const say = vi.fn<Say>().mockResolvedValue(true);
    const run = runNanoConversation({ capture, say, setPhase: vi.fn(), answer: vi.fn() }, stop.signal);
    await vi.advanceTimersByTimeAsync(250);
    await expect(run).resolves.toBe('unavailable');
    expect(capture.mock.calls.map(call => call[0])).toEqual(['wake', 'question', 'question']);
    expect(say.mock.calls.map(call => call[0])).toEqual([NANO_GREETING]);
  });
});

it.each([
  ['Nano ơi, tôi đang chạy bao nhiêu ki lô mét một giờ?', 'speed'],
  ['Tốc độ của tôi là bao nhiêu?', 'speed'],
  ['Còn bao xa nữa khi đến nơi?', 'distance'],
  ['Còn bao lâu nữa thì đến nơi?', 'eta'],
  ['Tiếp theo mình rẽ bên nào?', 'turn'],
  ['Tôi hơi buồn ngủ', 'rest'],
  ['Tôi không buồn ngủ', 'unrecognized'],
  ['Đu tắc', 'unrecognized'],
  ['Chúa bao nhiêu ki lô mét giờ', 'unrecognized'],
])('handles spoken Vietnamese: %s', (phrase, intent) => {
  expect(parseDrivingIntent(phrase)).toBe(intent);
});

it('includes one spoken example in the same ten seconds even if the next capture hangs', async () => {
  vi.useFakeTimers();
  try {
    const stop = new AbortController();
    const spoken: string[] = [];
    const capture = vi.fn<Capture>().mockResolvedValueOnce('wake').mockResolvedValueOnce({question:'Còn bao lâu?'})
      .mockImplementationOnce((_mode,_signal,ms)=>new Promise(r=>setTimeout(()=>r('silent'),ms)))
      .mockImplementationOnce(()=>new Promise(()=>{}));
    const run=runNanoConversation({suggest:true,capture,setPhase:vi.fn(),answer:()=>({text:'Hai phút.'}),
      say:async text=>{
        spoken.push(text);
        if(text===NANO_TIP) await new Promise(r=>setTimeout(r,1500));
        if(text===NANO_FAREWELL) stop.abort();
        return true;
      }},stop.signal);
    await vi.advanceTimersByTimeAsync(9999);
    expect(spoken).toEqual([NANO_GREETING,'Hai phút.',NANO_TIP]);
    expect(capture.mock.calls[3][2]).toBe(4500);
    await vi.advanceTimersByTimeAsync(1);
    expect(spoken.at(-1)).toBe(NANO_FAREWELL);
    expect(capture.mock.calls[3][1].aborted).toBe(true);
    await run;
  } finally { vi.useRealTimers(); }
});

describe('Nano recovers within the original window',()=>{
  beforeEach(()=>vi.useFakeTimers());
  afterEach(()=>vi.useRealTimers());
  it('survives audio interruption and finishes the next idle window exactly once',async()=>{
    const stop=new AbortController();
    const capture=vi.fn<Capture>().mockResolvedValueOnce('wake').mockResolvedValueOnce('interrupted')
      .mockResolvedValueOnce('retry').mockResolvedValueOnce({question:'Phương tiện mình đang dùng là gì?'})
      .mockResolvedValueOnce('busy').mockImplementationOnce(()=>new Promise(()=>{}));
    const say=vi.fn<Say>().mockImplementation(async text=>{
      if(text===NANO_FAREWELL) stop.abort();
      return text!==NANO_GREETING;
    });
    const run=runNanoConversation({capture,say,answer:()=>({text:'Xe máy.'}),setPhase:vi.fn()},stop.signal);
    await vi.advanceTimersByTimeAsync(10499);
    expect(capture.mock.calls[3][2]).toBe(9500);
    expect(say.mock.calls.map(([s])=>s)).toEqual([NANO_GREETING,'Xe máy.']);
    await vi.advanceTimersByTimeAsync(1);
    await run;
    expect(say.mock.calls.map(([s])=>s)).toEqual([NANO_GREETING,'Xe máy.',NANO_FAREWELL]);
  });
  it('rejects late unconfirmed text and bounds an unavailable wake recognizer',async()=>{
    const capture=vi.fn<Capture>().mockResolvedValueOnce('wake')
      .mockImplementationOnce(()=>new Promise(r=>setTimeout(()=>r({question:'xe gì'}),11000)))
      .mockResolvedValue('retry');
    const answer=vi.fn(),say=vi.fn<Say>().mockResolvedValue(true);
    const run=runNanoConversation({capture,say,answer,setPhase:vi.fn(),localDecode:true},new AbortController().signal);
    await vi.advanceTimersByTimeAsync(13000);
    expect(await run).toBe('unavailable');
    expect(answer).not.toHaveBeenCalled();
    expect(say.mock.calls.map(([s])=>s)).toEqual([NANO_GREETING,NANO_FAREWELL]);
  });
});
