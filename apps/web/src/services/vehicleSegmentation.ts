import type { VehicleType } from './vehiclesService';
import { encodeVehicleJpeg, VehiclePhotoError } from './vehicleCatalog';

const neutralBackground = '#e9f0f8';

interface PixelRegion {
  pixels: number[];
  x1: number;
  x2: number;
  y1: number;
  y2: number;
}

export function selectVehicleRegion(categories: Uint8Array, width: number, height: number, label: number): PixelRegion {
  if (!width || !height || width * height !== categories.length || label <= 0) throw new Error('Invalid segmentation mask');
  const seen = new Uint8Array(categories.length);
  const regions: PixelRegion[] = [];
  for (let index = 0; index < categories.length; index++) {
    if (seen[index] || categories[index] !== label) continue;
    const part: PixelRegion = { pixels: [index], x1: width, x2: 0, y1: height, y2: 0 };
    seen[index] = 1;
    for (let cursor = 0; cursor < part.pixels.length; cursor++) {
      const point = part.pixels[cursor], x = point % width, y = Math.floor(point / width);
      part.x1 = Math.min(part.x1, x); part.x2 = Math.max(part.x2, x);
      part.y1 = Math.min(part.y1, y); part.y2 = Math.max(part.y2, y);
      const adjacent = [x > 0 ? point - 1 : -1, x + 1 < width ? point + 1 : -1,
        y > 0 ? point - width : -1, y + 1 < height ? point + width : -1];
      for (const neighbor of adjacent) {
        if (neighbor >= 0 && !seen[neighbor] && categories[neighbor] === label) {
          seen[neighbor] = 1;
          part.pixels.push(neighbor);
        }
      }
    }
    regions.push(part);
  }
  regions.sort((a, b) => b.pixels.length - a.pixels.length);
  const main = regions[0];
  if (!main || main.pixels.length < categories.length * 0.045 ||
      main.pixels.length > categories.length * 0.92 ||
      main.x2 - main.x1 < width * 0.17 || main.y2 - main.y1 < height * 0.17 ||
      (regions[1]?.pixels.length ?? 0) > main.pixels.length * 0.30) {
    throw new Error('Vehicle not clear in photo');
  }
  return main;
}

export function vehicleRegionForType(categories: Uint8Array, width: number, height: number,
  labels: readonly string[], type: VehicleType): PixelRegion {
  const classNames = { motorbike: ['motorbike', 'motorcycle'], car: ['car'] };
  const other: VehicleType = type === 'motorbike' ? 'car' : 'motorbike';
  const find = (vehicle: VehicleType) => {
    const label = labels.findIndex(name => classNames[vehicle].includes(name));
    try { return selectVehicleRegion(categories, width, height, label); }
    catch { return null; }
  };
  const expected = find(type);
  const alternative = find(other);
  if (alternative && (!expected || alternative.pixels.length > expected.pixels.length * 2)) {
    throw new VehiclePhotoError('type-mismatch', other);
  }
  if (!expected || (alternative && alternative.pixels.length > expected.pixels.length * 0.5)) {
    throw new VehiclePhotoError('not-isolated');
  }
  return expected;
}

export async function isolateVehiclePhoto(source: HTMLCanvasElement, type: VehicleType): Promise<string> {
  const { FilesetResolver, ImageSegmenter } = await import('@mediapipe/tasks-vision');
  const assets = new URL(import.meta.env.BASE_URL + 'local-road-scan/', window.location.origin);
  const vision = await FilesetResolver.forVisionTasks(assets.href.replace(/\/$/, ''));
  const segmenter = await ImageSegmenter.createFromOptions(vision, {
    baseOptions: { modelAssetPath: new URL('deeplab-v3.tflite', assets).href, delegate: 'CPU' },
    runningMode: 'IMAGE', outputCategoryMask: true, outputConfidenceMasks: false,
  });
  try {
    const labels = segmenter.getLabels().map(label => label.toLowerCase().trim());
    let result: string | undefined;
    let failure: unknown;
    segmenter.segment(source, masks => {
      const mask = masks.categoryMask;
      if (!mask) throw new Error('No segmentation mask');
      let region: PixelRegion;
      try { region = vehicleRegionForType(mask.getAsUint8Array(), mask.width, mask.height, labels, type); }
      catch (error) { failure = error; return; }
      const alpha = new Uint8Array(mask.width * mask.height);
      for (const index of region.pixels) alpha[index] = 1;
      const context = source.getContext('2d', { willReadFrequently: true });
      if (!context) throw new Error('Canvas unavailable');
      const pixels = context.getImageData(0, 0, source.width, source.height);
      for (let y = 0; y < source.height; y++) {
        const offset = Math.floor(y * mask.height / source.height) * mask.width;
        for (let x = 0; x < source.width; x++) {
          if (!alpha[offset + Math.floor(x * mask.width / source.width)]) {
            pixels.data[(y * source.width + x) * 4 + 3] = 0;
          }
        }
      }
      context.putImageData(pixels, 0, 0);
      const startX = Math.floor(region.x1 * source.width / mask.width);
      const startY = Math.floor(region.y1 * source.height / mask.height);
      const width = Math.ceil((region.x2 + 1) * source.width / mask.width) - startX;
      const height = Math.ceil((region.y2 + 1) * source.height / mask.height) - startY;
      const scale = Math.min(1, 960 / Math.max(width, height));
      const out = document.createElement('canvas');
      out.width = Math.max(64, Math.ceil(width * scale) + 24);
      out.height = Math.max(64, Math.ceil(height * scale) + 24);
      const output = out.getContext('2d');
      if (!output) throw new Error('Canvas unavailable');
      output.fillStyle = neutralBackground;
      output.fillRect(0, 0, out.width, out.height);
      output.drawImage(source, startX, startY, width, height,
        (out.width - width * scale) / 2, (out.height - height * scale) / 2, width * scale, height * scale);
      try { result = encodeVehicleJpeg(out); }
      catch (error) { failure = error; }
    });
    if (failure) throw failure;
    if (!result) throw new Error('Vehicle photo is unavailable');
    return result;
  } finally { segmenter.close(); }
}

