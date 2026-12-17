import type { VehicleType } from './vehiclesService';
import { vehicleCandidates as match, type VehicleCatalogEntry } from '@novaway/shared-types';
export { vehicleCatalog, normalizeVehicleName } from '@novaway/shared-types';

export function vehicleCandidates(query: string, type: VehicleType): VehicleCatalogEntry[] {
  return match(query, type).matches;
}

export class VehiclePhotoError extends Error {
  readonly reason: 'size' | 'decode' | 'too-small' | 'not-isolated' | 'type-mismatch';
  readonly detectedType?: VehicleType;

  constructor(
    reason: VehiclePhotoError['reason'],
    detectedType?: VehicleType,
  ) {
    super(reason);
    this.reason = reason;
    this.detectedType = detectedType;
  }
}

async function decodeImage(url: string): Promise<HTMLImageElement> {
  const image = new Image();
  await new Promise<void>((resolve, reject) => {
    image.onload = () => resolve();
    image.onerror = () => reject(new VehiclePhotoError('decode'));
    image.src = url;
  });
  return image;
}

async function readVehicleCanvas(file: File, limit: number, background = '#ffffff') {
  if (!file.size || file.size > 30 * 1024 * 1024) throw new VehiclePhotoError('size');
  const url = URL.createObjectURL(file);
  try {
    const image = await decodeImage(url);
    if (Math.min(image.naturalWidth, image.naturalHeight) < 64) throw new VehiclePhotoError('too-small');
    const scale = Math.min(1, limit / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(64, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(64, Math.round(image.naturalHeight * scale));
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) throw new VehiclePhotoError('decode');
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally { URL.revokeObjectURL(url); }
}

export async function prepareVehiclePhoto(file: File, type: VehicleType, overhead = false): Promise<string> {
  const canvas = await readVehicleCanvas(file, 1200);
  try {
    const { isolateVehiclePhoto } = await import('./vehicleSegmentation');
    return await isolateVehiclePhoto(canvas, type);
  } catch (error) {
    if (error instanceof VehiclePhotoError) {
      if (overhead && error.reason === 'not-isolated') {
        const prepared = await prepareTransparentOverheadPhoto(file);
        if (prepared) return prepared;
      }
      throw error;
    }
    throw new VehiclePhotoError('not-isolated');
  }
}

async function prepareTransparentOverheadPhoto(file: File) {
  const source = await readVehicleCanvas(file, 960, '');
  const context = source.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  const { width, height } = source;
  const rgba = context.getImageData(0, 0, width, height).data;
  let opaque = 0;
  let transparentEdges = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const alpha = rgba[(y * width + x) * 4 + 3];
      if (alpha > 220) opaque++;
      if (alpha === 0 && (x === 0 || y === 0 || x === width - 1 || y === height - 1)) transparentEdges++;
    }
  }
  if (transparentEdges < (width + height - 2) * 1.4 || opaque < width * height * 0.1 ||
      opaque > width * height * 0.8) return;
  context.globalCompositeOperation = 'destination-over';
  context.fillStyle = '#e9f0f8';
  context.fillRect(0, 0, width, height);
  return encodeVehicleJpeg(source);
}

export async function prepareVehicleLookupPhoto(file: File): Promise<string> {
  const canvas = await readVehicleCanvas(file, 1000);
  return encodeVehicleJpeg(canvas);
}

export function encodeVehicleJpeg(canvas: HTMLCanvasElement): string {
  // Both saving and identification accept a 240,000-character data URI.
  for (const quality of [0.86, 0.72, 0.56, 0.42]) {
    const data = canvas.toDataURL('image/jpeg', quality);
    if (data.length <= 240000) return data;
  }
  const smaller = document.createElement('canvas');
  smaller.width = Math.max(1, Math.round(canvas.width * 0.65));
  smaller.height = Math.max(1, Math.round(canvas.height * 0.65));
  const context = smaller.getContext('2d');
  if (!context) throw new VehiclePhotoError('decode');
  context.drawImage(canvas, 0, 0, smaller.width, smaller.height);
  const data = smaller.toDataURL('image/jpeg', 0.60);
  if (data.length > 240000) throw new VehiclePhotoError('size');
  return data;
}
