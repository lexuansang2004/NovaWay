import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const web = fileURLToPath(new URL('../../apps/web/', import.meta.url));
const require = createRequire(join(web, 'package.json'));
const sdk = dirname(require.resolve('@mediapipe/tasks-vision'));
const output = join(web, 'public', 'local-road-scan');
const url = 'https://storage.googleapis.com/mediapipe-models/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite';
const sha256 = '0720bf247bd76e6594ea28fa9c6f7c5242be774818997dbbeffc4da460c723bb';

const localCopy = process.argv[2];
const model = localCopy ? await readFile(localCopy) : await fetch(url, {
  signal: AbortSignal.timeout(60_000),
}).then(async response => {
  if (!response.ok) throw new Error('Unable to download the pinned road scan model.');
  return Buffer.from(await response.arrayBuffer());
});
if (createHash('sha256').update(model).digest('hex') !== sha256) {
  throw new Error('Road scan model checksum mismatch.');
}

const segmentationPath = 'deeplab-v3.tflite';
const segmentation = await readFile(join(output, segmentationPath)).catch(() => fetch(
  'https://storage.googleapis.com/mediapipe-models/image_segmenter/deeplab_v3/float32/1/deeplab_v3.tflite',
  { signal: AbortSignal.timeout(60_000) },
).then(async response => {
  if (!response.ok) throw new Error('Unable to download the pinned vehicle segmentation model.');
  return Buffer.from(await response.arrayBuffer());
}));
if (createHash('sha256').update(segmentation).digest('hex') !==
    'ff36e24d40547fe9e645e2f4e8745d1876d6e38b332d39a82f0bf0f5d1d561b3') {
  throw new Error('Vehicle segmentation model checksum mismatch.');
}

await mkdir(output, { recursive: true });
await Promise.all([
  ...['vision_wasm_internal', 'vision_wasm_nosimd_internal'].flatMap(name =>
    ['js', 'wasm'].map(extension => copyFile(
      join(sdk, 'wasm', name + '.' + extension),
      join(output, name + '.' + extension),
    ))),
  writeFile(join(output, 'efficientdet-lite0.tflite'), model),
  writeFile(join(output, segmentationPath), segmentation),
]);
console.log('Pinned road scan runtime is ready.');

