export const JOURNEY_GREETING = [
  { lang: 'vi-VN', text: 'Chào bạn, chúc bạn có chuyến đi vui vẻ và an toàn.' },
  { lang: 'en-US', text: 'Hello! Have a pleasant and safe journey.' },
] as const;

export async function speakJourneyWelcome(synth: SpeechSynthesis = window.speechSynthesis,
  create: (text: string) => SpeechSynthesisUtterance = text => new SpeechSynthesisUtterance(text), signal?: AbortSignal): Promise<void> {
  if (!synth) throw new Error('Trình duyệt chưa hỗ trợ lời chào bằng giọng nói.');
  const voices = synth.getVoices();
  const selected = JOURNEY_GREETING.map(item => [...voices].sort((a, b) => Number(b.localService) - Number(a.localService)).find(v => v.lang.toLowerCase().startsWith(item.lang.slice(0, 2))));
  if (selected.some(v => !v)) throw new Error('Thiết bị chưa có đủ giọng tiếng Việt và tiếng Anh để phát lời chào song ngữ.');
  synth.cancel();
  for (let i = 0; i < JOURNEY_GREETING.length; i++) {
    if (signal?.aborted) throw new Error('Đã dừng lời chào.');
    await new Promise<void>((resolve, reject) => {
      const item = JOURNEY_GREETING[i], utterance = create(item.text);
      utterance.lang = item.lang;
      utterance.voice = selected[i]!;
      const cleanup = () => { clearTimeout(timer); signal?.removeEventListener('abort', abort); };
      const abort = () => { cleanup(); reject(new Error('Đã dừng lời chào.')); synth.cancel(); };
      const timer = setTimeout(() => { cleanup(); reject(new Error('Chưa phát được lời chào. Hãy thử lại.')); synth.cancel(); }, 20000);
      signal?.addEventListener('abort', abort, { once: true });
      utterance.onend = () => { cleanup(); resolve(); };
      utterance.onerror = () => { cleanup(); reject(new Error('Không phát được lời chào trên thiết bị này.')); };
      try { synth.speak(utterance); } catch { cleanup(); reject(new Error('Không phát được lời chào trên thiết bị này.')); }
    });
  }
}
