import { afterEach, describe, expect, it, vi } from 'vitest';
import { speakJourneyWelcome } from './journeySpeech';

function fixture(languages = ['vi-VN', 'en-US']) {
  const spoken: SpeechSynthesisUtterance[] = [];
  const synth = { getVoices: () => languages.map(lang => ({ lang, localService: true })), cancel: vi.fn(), speak: vi.fn((u: SpeechSynthesisUtterance) => spoken.push(u)) };
  const create = (text: string) => ({ text } as SpeechSynthesisUtterance);
  return { spoken, synth, run: (signal?: AbortSignal) => speakJourneyWelcome(synth as unknown as SpeechSynthesis, create, signal) };
}
afterEach(() => vi.useRealTimers());
describe('journey greeting speech boundary', () => {
  it('finishes Vietnamese before starting English, with exact approved text', async () => {
    const f = fixture(); const pending = f.run();
    expect(f.spoken.map(u => [u.lang, u.text])).toEqual([['vi-VN', 'Chào bạn, chúc bạn có chuyến đi vui vẻ và an toàn.']]);
    f.spoken[0].onend!({} as SpeechSynthesisEvent); await Promise.resolve();
    expect(f.spoken.map(u => [u.lang, u.text])).toEqual([
      ['vi-VN', 'Chào bạn, chúc bạn có chuyến đi vui vẻ và an toàn.'], ['en-US', 'Hello! Have a pleasant and safe journey.'],
    ]);
    f.spoken[1].onend!({} as SpeechSynthesisEvent); await pending;
  });
  it.each([[], ['vi-VN'], ['en-US']])('does not misreport bilingual success when voices are %j', async (...args) => {
    const f = fixture(args as string[]);
    await expect(f.run()).rejects.toThrow('chưa có đủ giọng');
    expect(f.spoken).toEqual([]);
  });
  it('does not start English after a Vietnamese synthesis error', async () => {
    const f = fixture(); const pending = f.run();
    f.spoken[0].onerror!({} as SpeechSynthesisErrorEvent);
    await expect(pending).rejects.toThrow('Không phát'); expect(f.spoken).toHaveLength(1);
  });
  it('times out instead of claiming a stalled voice completed', async () => {
    vi.useFakeTimers(); const f = fixture(); const pending = expect(f.run()).rejects.toThrow('Chưa phát');
    await vi.advanceTimersByTimeAsync(20000); await pending; expect(f.spoken).toHaveLength(1);
  });
  it('cancels on navigation without speaking the second language', async () => {
    const f = fixture(); const controller = new AbortController(); const pending = f.run(controller.signal);
    controller.abort(); await expect(pending).rejects.toThrow('Đã dừng'); expect(f.spoken).toHaveLength(1); expect(f.synth.cancel).toHaveBeenCalledTimes(2);
  });
  it('a synchronous onend emitted by cancel cannot turn a timeout into success', async () => {
    vi.useFakeTimers(); const f = fixture();
    f.synth.cancel.mockImplementation(() => f.spoken.at(-1)?.onend?.({} as SpeechSynthesisEvent));
    const pending = expect(f.run()).rejects.toThrow('Chưa phát');
    await vi.advanceTimersByTimeAsync(20000); await pending;
    expect(f.spoken).toHaveLength(1);
  });
});
