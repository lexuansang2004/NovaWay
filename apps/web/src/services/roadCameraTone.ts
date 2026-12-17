export const ROAD_TONE_SECONDS = 3;

export class RoadCameraTone {
  private context: AudioContext | null = null;

  activate() {
    if (!window.AudioContext) return;
    try {
      this.context ??= new AudioContext();
      if (this.context.state === 'suspended') void this.context.resume().catch(() => {});
    } catch { /* Camera remains available when the audio device is busy. */ }
  }

  available() {
    return this.context?.state === 'running';
  }

  play(signal: AbortSignal, onStart?: () => void): Promise<void> {
    const context = this.context;
    if (context?.state !== 'running' || signal.aborted) return Promise.reject(Error('Camera tone unavailable'));
    return new Promise(resolve => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      oscillator.frequency.value = 820;
      oscillator.connect(gain);
      gain.connect(context.destination);
      const at = context.currentTime;
      gain.gain.setValueAtTime(0, at);
      for (const second of [0, .9, 1.8, 2.7]) {
        gain.gain.setValueAtTime(0, at + second);
        gain.gain.linearRampToValueAtTime(.10, at + second + .025);
        gain.gain.linearRampToValueAtTime(0, at + second + .20);
      }
      const finish = () => {
        signal.removeEventListener('abort', abort);
        oscillator.onended = null;
        oscillator.disconnect();
        gain.disconnect();
        resolve();
      };
      const abort = () => { oscillator.stop(); finish(); };
      oscillator.onended = finish;
      signal.addEventListener('abort', abort, { once: true });
      oscillator.start(at);
      oscillator.stop(at + ROAD_TONE_SECONDS);
      onStart?.();
    });
  }

  close() {
    if (this.context && this.context.state !== 'closed') void this.context.close().catch(() => {});
    this.context = null;
  }
}
