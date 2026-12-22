import { describe, expect, it } from 'vitest';
import { advanceOpticalTrack, opticalForwardReading, recentOpticalReading } from './roadOpticalContact';
import type { RoadObject } from './roadObjectDetector';

const orientation = { beta: 80, gamma: 0, at: 1000, heading: null };
function car(distance: number, shift = 0): RoadObject {
  const width = 800 / distance;
  const height = 960 / distance;
  return { kind: 'car', label: 'Ô tô', x: 360 + shift - width / 2, y: 640 - height / 2, width, height };
}
function frame(distance: number, index: number, shift = 0) {
  return { at: index * 500, width: 720, height: 1280, objects: [car(distance, shift)] };
}
function run(distances: number[], shifts = distances.map(() => 0)) {
  let history: ReturnType<typeof advanceOpticalTrack> = [];
  for (const [index, distance] of distances.entries()) {
    history = advanceOpticalTrack(history, frame(distance, index, shifts[index]), 0, orientation);
  }
  return history;
}

describe('trial optical time to contact', () => {
  it('estimates relative optical TTC from stable expanding boxes without using metric gap', () => {
    const history = run([12, 11, 10, 9, 8]);
    expect(opticalForwardReading(history)?.contact.seconds).toBeCloseTo(4, 6);
  });

  it('tolerates a small detection error but withholds steady or departing targets', () => {
    expect(opticalForwardReading(run([12, 11.2, 10, 9.2, 8]))?.contact.seconds).toBeCloseTo(4, 0);
    expect(opticalForwardReading(run([10, 10, 10, 10, 10]))).toBeNull();
    expect(opticalForwardReading(run([8, 9, 10, 11, 12]))).toBeNull();
    expect(opticalForwardReading(run([10, 8, 12, 8, 10]))).toBeNull();
  });

  it('rejects passing to the side, clipped targets, sudden turns and ambiguous replacement', () => {
    expect(opticalForwardReading(run([12, 11, 10, 9, 8], [0, 20, 40, 60, 80]))).toBeNull();
    const history = run([12, 11, 10, 9, 8]);
    expect(advanceOpticalTrack(history, frame(7, 5), 20, orientation)).toHaveLength(1);
    const clipped = { ...frame(7, 5), objects: [{ ...car(7), x: 0 }] };
    expect(advanceOpticalTrack(history, clipped, 0, orientation)).toHaveLength(0);
    const replacement = { ...frame(7, 5), objects: [car(7, -30), car(7, 30)] };
    expect(advanceOpticalTrack(history, replacement, 0, orientation)).toHaveLength(0);
    expect(advanceOpticalTrack(history, null, 0, orientation)).toHaveLength(0);
  });
});

it('recovers when a lead vehicle starts closing after an irregular interval', () => {
  const track = run([8, 9, 10, 9, 8]);
  expect(opticalForwardReading(track)).toBeNull();
  expect(recentOpticalReading(track)?.contact.seconds).toBeCloseTo(4);
  for (const seq of [[10, 8, 12, 8, 10], [10, 10, 10, 10], [8, 9, 10, 11]]) {
    expect(recentOpticalReading(run(seq))).toBeNull();
  }
});
