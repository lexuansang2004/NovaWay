import { describe, it, expect } from 'vitest';
import { visibleRoadItems } from './roadObjectPresentation';
import { calibrateGround } from './roadGroundRange';
import type { RoadObjectKind } from './roadObjectDetector';

const box = (kind: RoadObjectKind, x: number, y: number) => ({
  kind, label: kind, x, y, width: 70, height: 80,
});

describe('road camera presentation', () => {
  it('reserves one place for a sign, prioritizes central objects, and caps clutter', () => {
    const items = visibleRoadItems({ width: 640, height: 480, objects: [
      box('chair', 270, 190), box('dog', 288, 230), box('traffic light', 450, 25),
      box('stop sign', 290, 80), box('bench', 70, 290), box('potted plant', 480, 310),
    ] }, null);
    expect(items.map(item => item.object.kind)).toEqual(['stop sign', 'dog', 'chair']);
    expect(items.map(item => item.group)).toEqual(['signs', 'animals', 'obstacles']);
  });

  it('separates camera signs from distance estimates based on ground contact', () => {
    const ground = calibrateGround([
      { x: .2, y: .9 }, { x: .8, y: .9 }, { x: .64, y: .4 }, { x: .36, y: .4 },
    ], { near: 2, far: 10, width: 4, cameraHeight: 1.1, frontOffset: .6 });
    const items = visibleRoadItems({ width: 640, height: 480, objects: [
      box('stop sign', 290, 240), box('chair', 290, 240),
    ] }, ground);
    expect(items[0].estimate).toBeNull();
    expect(items[1].estimate!.frontMeters).toBeGreaterThan(0);
  });
});

