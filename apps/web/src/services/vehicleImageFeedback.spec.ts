import { describe, expect, it } from 'vitest';
import { vehicleRegionForType } from './vehicleSegmentation';
import { clearVehiclePhotoMatte } from './vehicleCutout';

describe('vehicle image feedback', () => {
  const width = 30;
  const height = 30;
  const labels = ['background', 'car', 'motorbike'];
  const rectangle = (mask: Uint8Array, x: number, label: number) => {
    for (let y = 5; y < 18; y++) mask.fill(label, y * width + x, y * width + x + 9);
  };

  it('diagnoses a single clear vehicle of either wrong type and accepts the matching type', () => {
    const car = new Uint8Array(width * height);
    rectangle(car, 4, 1);
    expect(() => vehicleRegionForType(car, width, height, labels, 'motorbike'))
      .toThrow(expect.objectContaining({ reason: 'type-mismatch', detectedType: 'car' }));
    expect(vehicleRegionForType(car, width, height, labels, 'car').pixels).toHaveLength(117);
    const bike = new Uint8Array(width * height);
    rectangle(bike, 4, 2);
    expect(() => vehicleRegionForType(bike, width, height, labels, 'car'))
      .toThrow(expect.objectContaining({ reason: 'type-mismatch', detectedType: 'motorbike' }));
  });

  it('does not diagnose the wrong class when two plausible vehicles compete', () => {
    const mask = new Uint8Array(width * height);
    rectangle(mask, 4, 1);
    rectangle(mask, 17, 2);
    expect(() => vehicleRegionForType(mask, width, height, labels, 'motorbike'))
      .toThrow(expect.objectContaining({ reason: 'not-isolated' }));
  });

  it('clears only the neutral matte connected to an outside edge', () => {
    const pixels = new Uint8ClampedArray(5 * 5 * 4);
    for (let i = 0; i < 25; i++) pixels.set([233, 240, 248, 255], i * 4);
    for (const i of [6, 7, 8, 11, 13, 16, 17, 18]) pixels.set([22, 34, 45, 255], i * 4);
    expect(clearVehiclePhotoMatte(pixels, 5, 5)).toBe(16);
    expect(pixels[3]).toBe(0);
    expect(pixels[12 * 4 + 3]).toBe(255);
  });
});
