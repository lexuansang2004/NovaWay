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
