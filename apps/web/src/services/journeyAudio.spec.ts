/// <reference types="node" />
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { playJourneyWelcome } from './journeyAudio';

class TestAudio extends EventTarget {
  play = vi.fn(async () => {});
  pause = vi.fn();
}
afterEach(() => vi.useRealTimers());
describe('bundled bilingual greeting', () => {
  it('ships the approved Vietnamese segment, silence, then English with verified PCM checksums', () => {
    const data = readFileSync(new URL('../../public/audio/journey-welcome-vi-en.wav', import.meta.url));
    const info = JSON.parse(readFileSync(new URL('../../public/audio/journey-welcome.json', import.meta.url), 'utf8'));
    expect(data.toString('ascii', 0, 4)).toBe('RIFF'); expect(data.toString('ascii', 8, 12)).toBe('WAVE');
    expect(data.readUInt16LE(20)).toBe(1); expect(data.readUInt16LE(22)).toBe(1);
    expect(data.readUInt32LE(24)).toBe(22050); expect(data.readUInt16LE(34)).toBe(16);
    expect(createHash('sha256').update(data).digest('hex')).toBe('64731a8e8c2b702d30db12e1bdb8ce5f0c9fd90df5f13e550bdf69e5a4b66112');
    expect(info.segments.map((s: { text: string }) => s.text)).toEqual([
      'Chào bạn, chúc bạn có chuyến đi vui vẻ và an toàn.', 'Hello! Have a pleasant and safe journey.',
    ]);
    expect(info.gapFrames).toBe(11025);
    const pcm = data.subarray(44);
    for (const segment of info.segments) {
      const content = pcm.subarray(segment.startFrame * 2, (segment.startFrame + segment.frames) * 2);
      expect(createHash('sha256').update(content).digest('hex')).toBe(segment.pcmSha256);
    }
    const gap = pcm.subarray(info.segments[0].frames * 2, info.segments[1].startFrame * 2);
    expect(gap).toEqual(Buffer.alloc(22050)); expect(pcm.byteLength / 44100).toBeGreaterThan(5);
  });
  it('waits for ended instead of resolving when play merely starts', async () => {
    const audio = new TestAudio(); const done = vi.fn(); const create = vi.fn(() => audio as unknown as HTMLAudioElement);
    const pending = playJourneyWelcome(undefined, create).then(done);
    await Promise.resolve(); expect(done).not.toHaveBeenCalled();
    expect(create).toHaveBeenCalledWith('/audio/journey-welcome-vi-en.wav');
    audio.dispatchEvent(new Event('ended')); await pending; expect(done).toHaveBeenCalledTimes(1);
  });
  it('rejects blocked autoplay without reporting success', async () => {
    const audio = new TestAudio(); audio.play.mockRejectedValue(new Error('NotAllowedError'));
    await expect(playJourneyWelcome(undefined, () => audio as unknown as HTMLAudioElement)).rejects.toThrow('chưa cho phép');
    expect(audio.pause).toHaveBeenCalledTimes(1);
  });
  it('reports a missing/failed media file', async () => {
    const audio = new TestAudio(); const pending = playJourneyWelcome(undefined, () => audio as unknown as HTMLAudioElement);
    audio.dispatchEvent(new Event('error')); await expect(pending).rejects.toThrow('Không tải');
  });
  it('stops after navigation and ignores late ended', async () => {
    const audio = new TestAudio(); const owner = new AbortController(); const pending = playJourneyWelcome(owner.signal, () => audio as unknown as HTMLAudioElement);
    owner.abort(); audio.dispatchEvent(new Event('ended')); await expect(pending).rejects.toThrow('Đã dừng'); expect(audio.pause).toHaveBeenCalledOnce();
  });
  it('never creates media for an already cancelled owner', async () => {
    const owner = new AbortController(); owner.abort(); const create = vi.fn();
    await expect(playJourneyWelcome(owner.signal, create)).rejects.toThrow('Đã dừng'); expect(create).not.toHaveBeenCalled();
  });
  it('a stalled decoder has a bounded wait and cannot report success on pause', async () => {
    vi.useFakeTimers(); const audio = new TestAudio();
    audio.pause.mockImplementation(() => audio.dispatchEvent(new Event('ended')));
    const pending = expect(playJourneyWelcome(undefined, () => audio as unknown as HTMLAudioElement)).rejects.toThrow('chưa phát xong');
    await vi.advanceTimersByTimeAsync(20000); await pending;
  });
});
