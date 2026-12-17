'use strict';

const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const workspace = require('./workspace.cjs');

async function main() {
  const [runtimeArg, driverRoot, referenceFile, email, plate, mode] = process.argv.slice(2);
  assert(path.isAbsolute(driverRoot) && path.isAbsolute(referenceFile));
  assert(email && plate);
  const runtime = workspace.runtimePath(runtimeArg);
  const manifest = workspace.readManifest(runtime);
  const secrets = workspace.secrets(runtime);
  assert.equal(manifest.state, 'SCHEMA_READY');
  await workspace.marker(manifest, secrets);

  const source = fs.readFileSync(referenceFile);
  assert(source.length <= 524288);
  const reference = spawnSync(path.join(driverRoot, 'venv', 'Scripts', 'python.exe'), [
    '-B', path.join(workspace.root, 'tools', 'local-document-worker', 'worker.py'), path.join(driverRoot, 'models'),
  ], { input: JSON.stringify({ image: source.toString('base64') }), encoding: 'utf8',
    windowsHide: true, timeout: 25000, maxBuffer: 710000 });
  source.fill(0);
  assert.equal(reference.status, 0);
  const checked = JSON.parse(reference.stdout);
  assert(/^iVBORw0KGgo[A-Za-z0-9+/]+={0,2}$/.test(checked.png), 'Image failed verification');
  const roadPhoto = 'data:image/png;base64,' + checked.png;
  const { DataSource } = workspace.req('typeorm');
  const db = new DataSource({ type: 'postgres', url: workspace.url(manifest, secrets, true),
    migrations: [path.join(workspace.root, 'apps/backend/dist/database/migrations/*.js')] });
  await db.initialize();
  try {
    const rows = await db.query(
      'SELECT v.id FROM vehicles v JOIN users u ON u.id=v.user_id WHERE lower(u.email)=lower($1) AND v.license_plate=$2 AND v.brand_model ILIKE $3',
      [email, plate, '%nouvo%']);
    assert.equal(rows.length, 1, 'Expected one exact owned Nouvo');
    const pending = new Set((await db.query('SELECT name FROM migrations')).map(row => row.name));
    assert(db.migrations.every(entry => pending.has(entry.name || entry.constructor.name) ||
      (entry.name || entry.constructor.name) === 'AddSafetyAndRoadProfiles1794618000003'), 'Unexpected unapplied migration');
    const [{ count }] = await db.query("SELECT count(*)::int AS count FROM trips WHERE status='active'");
    if (mode === '--check') {
      console.log(JSON.stringify({ target: 'one matching vehicle', reference: 'validated', activeTrips: count }));
      return;
    }
    assert.equal(mode, '--apply', 'Pass --check or --apply');
    await db.runMigrations({ transaction: 'all' });
    const metadata = { variant: 'FI GP', model_code: '2XC1', model_year: 2015,
      color: 'Xanh dương / trắng (ảnh tham chiếu)', color_hex: '#2351ae', displacement_cc: 125,
      engine: 'FI · làm mát bằng dung dịch', catalog_id: 'yamaha-nouvo-gp-2015', geometry_confirmed: false };
    await db.transaction(async manager => {
      const saved = await manager.query(
        "WITH changed AS (UPDATE vehicles SET road_profile=$1::jsonb || COALESCE(road_profile,'{}'::jsonb), road_photo=$2, road_photo_kind='reference' WHERE id=$3 AND (road_photo_kind IS NULL OR road_photo_kind='reference') RETURNING id) SELECT count(*)::int AS count FROM changed",
        [JSON.stringify(metadata), roadPhoto, rows[0].id]);
      assert.equal(saved[0].count, 1, 'Captured photo was not replaced');
      const confirmed = await manager.query(
        "SELECT road_photo_kind FROM vehicles WHERE id=$1 AND road_profile->>'catalog_id'='yamaha-nouvo-gp-2015' AND octet_length(road_photo)>32",
        [rows[0].id]);
      assert.equal(confirmed[0]?.road_photo_kind, 'reference');
    });
    console.log(JSON.stringify({ target: 'one matching vehicle', reference: 'saved and verified', schema: 'ready', activeTrips: count }));
  } finally {
    await db.destroy();
  }
}

main().catch(error => {
  console.error('Vehicle profile setup stopped before completion. ' +
    (error?.code === 'ERR_ASSERTION' ? error.message : 'Private runtime or schema check failed.'));
  process.exitCode = 1;
});

