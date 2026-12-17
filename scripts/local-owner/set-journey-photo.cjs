'use strict';

const { spawnSync } = require('node:child_process');
const { existsSync, readFileSync, renameSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const w = require('./workspace.cjs');

async function main() {
  const [runtimeArg, python, source, email, model, overheadSource] = process.argv.slice(2);
  if (!python || !source || !email || !model || !path.isAbsolute(python) || !path.isAbsolute(source)) {
    throw new Error('Pass the owner runtime, Python, reviewed product image, owner email and unique model pattern.');
  }
  const runtime = w.runtimePath(runtimeArg);
  const manifest = w.readManifest(runtime);
  const secrets = w.secrets(runtime);
  await w.marker(manifest, secrets);

  // This is provisioning of a reviewed, face-free product photo by the workspace owner.
  // Arbitrary user uploads never reach this script.
  if (readFileSync(source).length > 5_000_000) throw new Error('Image exceeds provision size.');
  const normalized = spawnSync(python, ['-c', [
    'import cv2, sys',
    'image = cv2.imread(sys.argv[1], cv2.IMREAD_COLOR)',
    'assert image is not None and max(image.shape[:2]) <= 4096',
    'h, width = image.shape[:2]',
    'scale = min(1, 640 / max(h, width))',
    'image = cv2.resize(image, (round(width*scale), round(h*scale)), interpolation=cv2.INTER_AREA)',
    'ok, data = cv2.imencode(".jpg", image, [cv2.IMWRITE_JPEG_QUALITY, 88])',
    'assert ok',
    'sys.stdout.buffer.write(data.tobytes())',
  ].join('\n'), source], { maxBuffer: 123_000, windowsHide: true, timeout: 10_000 });
  if (normalized.status !== 0 || !normalized.stdout?.length) throw new Error('Unable to normalize product image.');

  let overheadPhoto;
  if (overheadSource) {
    if (!path.isAbsolute(overheadSource) || readFileSync(overheadSource).length > 12_000_000) {
      throw new Error('Invalid overhead source.');
    }
    const sprite = spawnSync(python, ['-c', [
      'import cv2, sys',
      'image = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED)',
      'assert image is not None and image.ndim == 3 and image.shape[2] == 4 and image[:,:,3].min() == 0',
      'height, width = image.shape[:2]',
      'scale = min(1, 384 / max(height, width))',
      'image = cv2.resize(image, (round(width*scale), round(height*scale)), interpolation=cv2.INTER_AREA)',
      'ok, data = cv2.imencode(".webp", image, [cv2.IMWRITE_WEBP_QUALITY, 85])',
      'assert ok',
      'sys.stdout.buffer.write(data.tobytes())',
    ].join('\n'), overheadSource], { maxBuffer: 70_000, windowsHide: true, timeout: 10_000 });
    if (sprite.status !== 0 || !sprite.stdout?.length) throw new Error('Unable to normalize overhead image.');
    overheadPhoto = 'data:image/webp;base64,' + sprite.stdout.toString('base64');
  }

  const { Client } = w.req('pg');
  const db = new Client({ connectionString: w.url(manifest, secrets), connectionTimeoutMillis: 2_000 });
  await db.connect();
  let vehicle;
  try {
    const rows = await db.query(
      'SELECT v.id, v.user_id FROM vehicles v JOIN users u ON u.id=v.user_id WHERE lower(u.email)=lower($1) AND v.brand_model ILIKE $2',
      [email, model],
    );
    if (rows.rowCount !== 1) throw new Error('Expected exactly one matching vehicle owned by this account.');
    vehicle = rows.rows[0];
  } finally {
    await db.end();
  }

  const destination = path.join(runtime, 'journey-vehicle-photo.json');
  const previous = existsSync(destination) ? JSON.parse(readFileSync(destination, 'utf8')) : null;
  const rangeProfile = previous?.ownerId === vehicle.user_id && previous?.vehicleId === vehicle.id
    ? previous.rangeProfile : undefined;
  const temporary = path.join(runtime, 'journey-vehicle-photo.' + process.pid + '.tmp');
  writeFileSync(temporary, JSON.stringify({
    ownerId: vehicle.user_id,
    vehicleId: vehicle.id,
    photo: 'data:image/jpeg;base64,' + normalized.stdout.toString('base64'),
    overheadPhoto,
    rangeProfile,
  }), { flag: 'wx' });
  renameSync(temporary, destination);
  console.log('Journey photo bound to one verified owner vehicle.');
}

main().catch(() => {
  process.exitCode = 1;
  console.error('Vehicle photo provisioning failed. Check the runtime, model match and image file.');
});

