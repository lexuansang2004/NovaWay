import { dirname, join } from 'node:path';

const vinfast = 'https://static-cms-prod.vinfastauto.com';
const vf3 = vinfast + '/statics/car/vf3/xe-dien-vinfast-vf3-';
const references = [
  { id: 'vinfast-vf3', url: vinfast + '/vf3-eco-infinity-blanc.png' },
  { id: 'vinfast-vf3', url: vf3 + 'ngoai-that-mat-truoc-mau-do-do-thi-desktop.webp' },
  { id: 'vinfast-vf3', url: vf3 + 'ngoai-that-mat-truoc-mau-vang-do-thi-desktop.webp' },
  { id: 'vinfast-vf3', url: vf3 + 'ngoai-that-phia-sau-mau-vang-desktop.webp' },
  { id: 'vinfast-vf3', url: 'https://vinfastotohaiphong.com.vn/images/attachment/2481vinfast-vf3.jpg' },
];
const maxBytes = 1_250_000;
let cache: { expires: number; files: Promise<Array<{ id: string; image: string }>> } | undefined;

async function publicImage(url: string): Promise<string> {
  try {
    const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(3500) });
    if (!response.ok || !/^image\/(png|jpe?g|webp)\b/iu.test(response.headers.get('content-type') ?? '') || !response.body) return '';
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let length = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return Buffer.concat(chunks, length).toString('base64');
      length += value.byteLength;
      if (length > maxBytes) { await reader.cancel(); return ''; }
      chunks.push(value);
    }
  } catch { return ''; }
}

function publicReferences() {
  if (cache && cache.expires > Date.now()) return cache.files;
  const entry = { expires: Date.now() + 30_000, files: Promise.all(references.map(async ({ id, url }) =>
    ({ id, image: await publicImage(url) }))).then(files => files.filter(file => file.image)) };
  cache = entry;
  void entry.files.then(files => { if (files.length === references.length) entry.expires = Date.now() + 21_600_000; });
  return entry.files;
}

export async function matchVehicleReference(photo: Buffer, read: (binary: string, args: string[], input: Buffer) => Promise<string>) {
  const python = process.env.VEHICLE_DOCUMENT_PYTHON;
  const worker = process.env.VEHICLE_DOCUMENT_WORKER;
  if (!python || !worker) return '';
  const files = await publicReferences();
  if (!files.length) return '';
  const pending = Buffer.from(JSON.stringify({ photo: photo.toString('base64'), references: files }));
  try {
    const id = (await read(python, ['-B', join(dirname(worker), 'vehicle-reference.py')], pending)).trim();
    return files.some(file => file.id === id) ? id : '';
  } finally { pending.fill(0); }
}
