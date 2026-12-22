import { describe, expect, it, vi, afterEach } from 'vitest';
import { NANO_GREETING } from './nanoConversation';
import { NanoVoice, voiceParts } from './nanoVoice';

describe('Nano Vietnamese audio', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('keeps decimal digits, hundreds and units', () => {
    expect(voiceParts('Tốc độ hiện tại 21,5 km/h.')).toEqual(['speed','20','mot','point','5','kmh']);
    expect(voiceParts('Còn khoảng 105 phút theo tuyến hiện tại.')).toEqual(['left','1','hundred','le','5','minutes']);
    expect(voiceParts('Còn khoảng 15.5 km đến điểm đến.')).toEqual(['left','15','point','5','km']);
    expect(voiceParts('Còn khoảng 850 m đến điểm đến.')).toEqual(['left','8','hundred','50','meters']);
    expect(voiceParts('Tốc độ ước tính 25 km/h.')).toEqual(['estimated','20','lam','kmh']);
    expect(voiceParts('Giới hạn theo dữ liệu tuyến là 50 km/h.')).toEqual(['limit','50','kmh']);
    expect(voiceParts('Còn khoảng 1000 phút theo tuyến hiện tại.')).toEqual([]);
    expect(voiceParts('Xe đang dùng: ví dụ.')).toEqual([]);
  });
  it('stops scheduled audio immediately on preemption and never sends the question', async () => {
    const cancel = new AbortController();
    const stop = vi.fn(), disconnect = vi.fn();
    const fetchPack = vi.fn(async () => new Response(JSON.stringify({clips:{hello:'AA=='}})));
    vi.stubGlobal('fetch',fetchPack);
    vi.stubGlobal('caches',undefined);
    vi.stubGlobal('AudioContext', class {
      state = 'running';
      currentTime = 0;
      async decodeAudioData(){ return { duration:2 }; }
      createBufferSource(){ return { start:vi.fn(), connect:vi.fn(), stop, disconnect }; }
      async close(){}
    });
    const voice = new NanoVoice();
    voice.enable();
    await expect(voice.play(NANO_GREETING,cancel.signal,()=>cancel.abort())).rejects.toThrow('interrupted');
    expect(stop).toHaveBeenCalledOnce();
    expect(disconnect).toHaveBeenCalledOnce();
    expect(fetchPack).toHaveBeenCalledWith(expect.stringMatching(/\/nano\/voice-v13$/),expect.objectContaining({credentials:'omit'}));
    expect(await voice.play('Tốc độ hiện tại 21,5 km/h.',new AbortController().signal)).toBe(false);
    expect(fetchPack).toHaveBeenCalledOnce();
    voice.close();
  });
});
