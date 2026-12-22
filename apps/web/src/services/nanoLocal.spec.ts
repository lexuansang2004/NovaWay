import { afterEach, expect, it, vi } from 'vitest';
import { microphonePermission, prepareNano, captureNano } from './assistantSpeechInput';

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
function install(postMessage: (r: {action: string}) => Promise<unknown>) {
  vi.stubGlobal('window', {isSecureContext:true, webkit:{messageHandlers:{novaWayAssistantSpeech:{postMessage}}}});
}
it('checks and requests microphone separately without starting speech', async () => {
  const actions:string[] = [];
  install(async ({action}) => {
    actions.push(action);
    return {state:action === 'mic-status' ? 'prompt' : 'granted'};
  });
  expect(await microphonePermission()).toBe('prompt');
  expect(await microphonePermission(true)).toBe('granted');
  expect(actions).toEqual(['mic-status','mic-request']);
});
it('closes browser test tracks and respects refusal', async () => {
  vi.stubGlobal('window',{});
  const stop = vi.fn();
  const getUserMedia = vi.fn().mockResolvedValueOnce({getTracks:()=>[{stop}]})
    .mockRejectedValueOnce(new DOMException('denied','NotAllowedError'));
  vi.stubGlobal('navigator',{mediaDevices:{getUserMedia}});
  expect(await microphonePermission(true)).toBe('granted');
  expect(stop).toHaveBeenCalledOnce();
  expect(await microphonePermission(true)).toBe('denied');
});
it('stops capture at 10 seconds while allowing local decoding to finish', async () => {
  vi.useFakeTimers();
  const actions:string[] = [];
  install(async ({action}) => {
    actions.push(action);
    if(action === 'nano-status') return {nano:true,state:'available',localDecode:true};
    if(action === 'nano-question') return new Promise(resolve=>setTimeout(()=>resolve({captured:true,transcript:'Còn bao xa'}),11000));
    return {};
  });
  expect(await prepareNano()).toBe('available');
  const input = captureNano('question',new AbortController().signal,10000);
  await vi.advanceTimersByTimeAsync(9999);
  expect(actions).not.toContain('stop');
  await vi.advanceTimersByTimeAsync(1);
  expect(actions.at(-1)).toBe('stop');
  await vi.advanceTimersByTimeAsync(1000);
  expect(await input).toEqual({question:'Còn bao xa',captured:true});
});

it('delivers a vehicle question captured before cutoff through the full conversation', async () => {
  vi.useFakeTimers();
  const actions:string[]=[];
  const stop = new AbortController();
  install(async ({action})=>{
    actions.push(action);
    if(action==='nano-status') return {nano:true,state:'available',localDecode:true};
    if(action==='nano-wake') return {wake:true};
    if(action==='nano-question') return new Promise(resolve=>setTimeout(()=>resolve({captured:true,transcript:'Xe mình đang dùng là gì?'}),11000));
    return {};
  });
  await prepareNano();
  const {runNanoConversation} = await import('./nanoConversation');
  const answer = vi.fn(()=>({text:'Xe máy.'}));
  const run=runNanoConversation({capture:captureNano, localDecode:true, setPhase:vi.fn(), answer,
    say: async s=>{ if(s==='Xe máy.') stop.abort();return true; }},stop.signal);
  await vi.advanceTimersByTimeAsync(10000);
  expect(actions).toContain('stop');
  expect(actions).not.toContain('abort');
  await vi.advanceTimersByTimeAsync(1000);
  expect(answer).toHaveBeenCalledWith('Xe mình đang dùng là gì?');
  await run;
});
