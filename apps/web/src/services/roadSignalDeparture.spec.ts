import { describe, expect, it } from 'vitest';
import { appendForwardSample, type ForwardSample } from './roadForwardContact';
import type { RoadObject } from './roadObjectDetector';
import { classifyRoadSignal, type RoadSignalColor } from './roadSignalColor';
import { advanceRoadDeparture, roadDepartureAnnouncing } from './roadSignalDeparture';

const car: RoadObject = { kind: 'car', label: 'Ô tô', x: 294, y: 110, width: 52, height: 128 };
const signal: RoadObject = { kind: 'traffic light', label: 'Đèn', x: 296, y: 40, width: 48, height: 16 };

function replay(frames: [RoadSignalColor | undefined, number][], options: { stopped?: boolean; ambiguous?: boolean } = {}) {
  let history: ForwardSample[] = [];
  let state: ReturnType<typeof advanceRoadDeparture> = null;
  return frames.map(([signalColor, gap], index) => {
    const at = index * 500;
    history = appendForwardSample(history, { object: car, gap, cameraMeters: gap + 1,
      lateral: 0, heading: 0, frameWidth: 640, frameHeight: 480, stopped: true, at });
    const objects = [car, { ...signal, signalColor }];
    if (options.ambiguous) objects.push({ ...signal, x: 380, signalColor: 'green' });
    state = advanceRoadDeparture(state, { width: 640, height: 480, at, objects }, history, options.stopped ?? true);
    return roadDepartureAnnouncing(state);
  });
}

describe('camera stop and departure cue', () => {
  const red: [RoadSignalColor, number][] = [['red', 6], ['red', 6], ['red', 6]];
  const green: [RoadSignalColor, number][] = [['green', 6.2], ['green', 6.8], ['green', 7.4]];
  it('requires three red frames followed by three green frames and confirmed lead movement', () => {
    expect(replay([...red, ...green])).toEqual([false, false, false, false, false, true]);
    expect(replay([...red, ['green', 6], ['green', 6], ['green', 6]]).at(-1)).toBe(false);
    expect(replay([...red, ['red', 7], ['red', 8], ['red', 9]]).at(-1)).toBe(false);
    expect(replay([...red.slice(1), ...green]).at(-1)).toBe(false);
    expect(replay([...red, ...green], { stopped: false }).at(-1)).toBe(false);
    expect(replay([...red, ...green], { ambiguous: true }).at(-1)).toBe(false);
  });

  it('recognizes a compact illuminated end and rejects conflicting crops', () => {
    const width = 48, height = 24, pixels = new Uint8ClampedArray(width * height * 4);
    const lamp = (left: number, red: number, green: number, blue: number) => {
      for (let y = 8; y < 17; y++) {
        for (let x = left; x < left + 9; x++) pixels.set([red, green, blue, 255], (y * width + x) * 4);
      }
    };
    lamp(5, 240, 20, 30);
    expect(classifyRoadSignal(pixels, width, height, true)).toBe('red');
    lamp(35, 12, 230, 62);
    expect(classifyRoadSignal(pixels, width, height, true)).toBeUndefined();
    lamp(5, 0, 0, 0);
    expect(classifyRoadSignal(pixels, width, height, true)).toBe('green');
  });
});
