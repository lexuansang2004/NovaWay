import { describe, expect, it } from 'vitest';
import { PRESET_LONG_EDGE_FOV, presetGround, roadMountPreset } from './roadMountPreset';
import { roadObjectRange, type GroundPoint } from './roadGroundRange';
import { visibleRoadItems } from './roadObjectPresentation';
import { appendForwardSample, forwardSample, stableForwardReading } from './roadForwardContact';

const now = 1000;
const capture = { hash: 'camera', width: 720, height: 1280, zoom: null };
const motorbike = roadMountPreset({ vehicle_type: 'motorbike', brand_model: null, photo: null })!;
const car = roadMountPreset({ vehicle_type: 'car', brand_model: null, photo: null, road_profile: { width_mm: 1920 } })!;

// Independent camera projection for a horizontal ground point and a pitch measured down from the horizon.
function imagePoint(east: number, forward: number, cameraHeight: number, pitch: number, width = 720, height = 1280): GroundPoint {
  const focal = Math.max(width, height) / (2 * Math.tan(PRESET_LONG_EDGE_FOV * Math.PI / 360));
  const depth = forward * Math.cos(pitch) + cameraHeight * Math.sin(pitch);
  return {
    x: .5 + focal * east / (width * depth),
    y: .5 + focal * (cameraHeight * Math.cos(pitch) - forward * Math.sin(pitch)) / (height * depth),
  };
}
const orientation = (beta: number, gamma = 0) => ({ beta, gamma, at: now, heading: null });

describe('camera mount defaults', () => {
  it('chooses the current vehicle type and reuses valid catalog width', () => {
    expect(motorbike).toMatchObject({ cameraHeight: 1.15, frontOffset: .55, vehicleWidth: .75 });
    expect(car).toMatchObject({ cameraHeight: 1.35, frontOffset: 1.6, vehicleWidth: 1.92 });
    expect(roadMountPreset({ brand_model: null, photo: null })).toBeNull();
  });

  it('recovers ground coordinates in portrait and landscape from a known pitched camera', () => {
    const pitch = 10 * Math.PI / 180;
    const portrait = presetGround(motorbike, capture, orientation(80), 0, now)!;
    const range = roadObjectRange(portrait, imagePoint(.4, 8, motorbike.cameraHeight, pitch))!;
    expect(range.cameraMeters).toBeCloseTo(Math.hypot(.4, 8, motorbike.cameraHeight), 6);
    expect(range.frontMeters).toBeCloseTo(Math.hypot(.4, 8 - motorbike.frontOffset), 6);
    const wide = { ...capture, width: 1280, height: 720 };
    const landscape = presetGround(car, wide, orientation(0, 80), 90, now)!;
    expect(roadObjectRange(landscape, imagePoint(.4, 10, car.cameraHeight, pitch, 1280, 720))?.cameraMeters)
      .toBeCloseTo(Math.hypot(.4, 10, car.cameraHeight), 6);
    expect(roadObjectRange(portrait, imagePoint(0, 25, motorbike.cameraHeight, pitch))).toBeNull();
  });

  it('rejects uncertain orientation and camera zoom', () => {
    expect(presetGround(motorbike, capture, orientation(0), 0, now)).toBeNull();
    expect(presetGround(motorbike, capture, orientation(110), 0, now)).toBeNull();
    expect(presetGround(motorbike, { ...capture, zoom: 2 }, orientation(80), 0, now)).toBeNull();
    expect(presetGround(motorbike, capture, orientation(80), 0, now + 2001)).toBeNull();
  });

  it('shows a provisional range and TTC without classifying a measured distance zone', () => {
    const ground = presetGround(motorbike, capture, orientation(80), 0, now)!;
    const pitch = 10 * Math.PI / 180;
    const frames = [8, 7, 6].map((distance, index) => {
      const point = imagePoint(0, distance, motorbike.cameraHeight, pitch);
      return { width: capture.width, height: capture.height, at: index * 500, objects: [
        { kind: 'car' as const, label: 'Ô tô', x: 320, y: point.y * capture.height - 120, width: 80, height: 120 },
      ] };
    });
    let history: ReturnType<typeof appendForwardSample> = [];
    for (const frame of frames) {
      const item = visibleRoadItems(frame, ground)[0];
      expect(item.estimate).toBeTruthy();
      expect(item.band).toBeNull();
      expect(item.trialBand).toBe('red');
      history = appendForwardSample(history, forwardSample(frame, ground,
        { width_mm: 750, geometry_confirmed: true }, frame.at, 0));
    }
    const result = stableForwardReading(history, 750);
    expect(result?.contact?.seconds).toBeCloseTo((6 - .55) / 2, 6);
    expect(result).toMatchObject({ red: false, enteringRed: false });
    const last = history.at(-1)!;
    expect(appendForwardSample(history, { ...last, at: 1500, estimatedMount: undefined })).toHaveLength(1);
  });
});
