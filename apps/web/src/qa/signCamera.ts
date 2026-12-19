import {
  openRoadObjectDetector,
  type RoadObjectDetector,
  type RoadObject,
} from '@/services/roadObjectDetector';

export function sameStop(a: RoadObject | undefined, b: RoadObject) {
  return (
    a &&
    Math.abs(a.x - b.x) < b.width * 0.3 &&
    Math.abs(a.y - b.y) < b.height * 0.3 &&
    Math.abs(a.width - b.width) < b.width * 0.3
  );
}
export async function start(
  video: HTMLVideoElement,
  signal: AbortSignal,
  ready: (box: RoadObject) => void,
  fail: () => void,
) {
  const stream = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment' },
    audio: false,
  });
  let detector: RoadObjectDetector | undefined,
    timer = 0;
  function close() {
    window.clearInterval(timer);
    detector?.close();
    detector = undefined;
    stream.getTracks().forEach((t) => t.stop());
    if (video.srcObject === stream) video.srcObject = null;
  }
  if (signal.aborted) return close();
  signal.addEventListener('abort', close, { once: true });
  video.srcObject = stream;
  try {
    await video.play();
    detector = await openRoadObjectDetector();
    if (signal.aborted) return close();
    let previous: RoadObject | undefined,
      count = 0;
    timer = window.setInterval(() => {
      try {
        const box = detector
          ?.detect(video, performance.now())
          .find(
            (b) => b.kind === 'stop sign' && b.width >= 32 && b.height >= 32,
          );
        count = box ? (sameStop(previous, box) ? count + 1 : 1) : 0;
        previous = box;
        if (box && count >= 3) ready(box);
      } catch {
        close();
        fail();
      }
    }, 250);
  } catch {
    close();
    if (!signal.aborted) fail();
  }
}
export function crop(
  video: HTMLVideoElement,
  canvas: HTMLCanvasElement,
  box?: RoadObject,
) {
  if (video.readyState < 2) throw Error('Chưa có khung hình');
  const w = video.videoWidth,
    h = video.videoHeight,
    size = Math.min(w, h) * 0.35;
  const area = box ?? {
    x: (w - size) / 2,
    y: (h - size) / 2,
    width: size,
    height: size,
  };
  canvas.width = 320;
  canvas.height = Math.min(400, Math.round((320 * area.height) / area.width));
  canvas
    .getContext('2d')!
    .drawImage(
      video,
      area.x,
      area.y,
      area.width,
      area.height,
      0,
      0,
      canvas.width,
      canvas.height,
    );
}
