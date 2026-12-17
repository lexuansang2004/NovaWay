'use strict';

const { readFileSync, renameSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const w = require('./workspace.cjs');

async function main() {
  const [runtimeArg, configuration, email, vehicleModel] = process.argv.slice(2);
  if (!configuration || !path.isAbsolute(configuration) || !email || !vehicleModel) {
    throw Error('Pass the private runtime, surveyed profile, owner email and exact vehicle model.');
  }
  const runtime = w.runtimePath(runtimeArg);
  const manifest = w.readManifest(runtime);
  const secrets = w.secrets(runtime);
  await w.marker(manifest, secrets);
  const source = readFileSync(configuration, 'utf8');
  if (source.length > 8192) throw Error('Invalid surveyed profile size.');
  const { readJourneyRangeProfile } = require(path.join(w.root, 'apps/backend/dist/vehicles/local-journey-range.js'));
  const rangeProfile = readJourneyRangeProfile(JSON.parse(source));
  if (!rangeProfile) throw Error('Invalid surveyed range profile.');

  const destination = path.join(runtime, 'journey-vehicle-photo.json');
  const vehicle = JSON.parse(readFileSync(destination, 'utf8'));
  const { Client } = w.req('pg');
  const db = new Client({ connectionString: w.url(manifest, secrets), connectionTimeoutMillis: 2_000 });
  await db.connect();
  try {
    const result = await db.query(
      'SELECT 1 FROM vehicles v JOIN users u ON u.id=v.user_id WHERE v.id=$1 AND u.id=$2 AND lower(u.email)=lower($3) AND lower(v.brand_model)=lower($4)',
      [vehicle.vehicleId, vehicle.ownerId, email, vehicleModel],
    );
    if (result.rowCount !== 1) throw Error('Vehicle identity did not match the existing private binding.');
    const temporary = destination + '.' + process.pid + '.tmp';
    writeFileSync(temporary, JSON.stringify({ ...vehicle, rangeProfile }), { flag: 'wx' });
    renameSync(temporary, destination);
  } finally {
    await db.end();
  }
  console.log('Range profile installed for one verified vehicle. Restart the private API to load it.');
}

main().catch(() => {
  process.exitCode = 1;
  console.error('Range profile provisioning failed. Check the surveyed file, vehicle and private runtime.');
});

