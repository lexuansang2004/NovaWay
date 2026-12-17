export const JOURNEY_AUDIO_URL = '/audio/journey-welcome-vi-en.wav';

/** Resume audio during the button gesture; only start the source after trip confirmation. */
export function prepareJourneyAudio() {
  if (typeof AudioContext === 'undefined') return null;
  try {
    const context = new AudioContext();
    let playing = false;
    void context.resume().catch(() => {});
    return {
      async play(signal: AbortSignal) {
        if (signal.aborted) return;
        if (context.state !== 'running') { await playJourneyWelcome(signal); return; }
        const response = await fetch(JOURNEY_AUDIO_URL, { signal });
        if (!response.ok) throw new Error('Không tải được âm thanh.');
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        if (signal.aborted) return;
        const source = context.createBufferSource();
        source.buffer = buffer;
        source.connect(context.destination);
        const stop = () => { try { source.stop(); } catch { /* Already ended. */ } };
        signal.addEventListener('abort', stop, { once: true });
        source.onended = () => { playing = false; source.disconnect(); signal.removeEventListener('abort', stop); };
        source.start();
        playing = true;
      },
      isPlaying: () => playing,
      close() { if (context.state !== 'closed') void context.close().catch(() => {}); },
    };
  } catch { return null; }
}

/** Fixed Vietnamese then English greeting, generated offline. No runtime TTS. */
export function playJourneyWelcome(signal?: AbortSignal, create: (url: string) => HTMLAudioElement = url => new Audio(url)): Promise<void> {
  if (signal?.aborted) return Promise.reject(new Error('Đã dừng lời chào.'));
  return new Promise<void>((resolve, reject) => {
    const audio = create(JOURNEY_AUDIO_URL);
    let settled = false;
    const cleanup = () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      audio.removeEventListener('ended', ended);
      audio.removeEventListener('error', failed);
    };
    const finish = (message?: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      if (message) { reject(new Error(message)); audio.pause(); }
      else resolve();
    };
    const ended = () => finish();
    const failed = () => finish('Không tải hoặc phát được lời chào. Hãy thử lại.');
    const abort = () => finish('Đã dừng lời chào.');
    const timer = setTimeout(() => finish('Lời chào chưa phát xong. Hãy thử lại.'), 20000);
    signal?.addEventListener('abort', abort, { once: true });
    audio.addEventListener('ended', ended);
    audio.addEventListener('error', failed);
    try { void audio.play().catch(() => finish('Trình duyệt chưa cho phép phát âm thanh.')); }
    catch { failed(); }
  });
}
