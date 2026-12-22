// Offline integration test. Run after backend build, with @electric-sql/pglite@0.6.3 and
// @electric-sql/pglite-postgis@0.3.3 available on NODE_PATH. No external database access.
const { PGlite } = require('@electric-sql/pglite'),
  { postgis } = require('@electric-sql/pglite-postgis'),
  assert = require('node:assert/strict'),
  uuid = require('node:crypto').randomUUID;
const root = process.cwd() + '/apps/backend/dist/';
const { RoadService } = require(root + 'road-memory/road.module.js');
const Migration = Object.values(require(root + 'database/migrations/1794618000010-RoadObservations.js'))[0];
async function main() {
  const pg = new PGlite({ extensions: { postgis } });
  try {
    await pg.exec(
      'CREATE EXTENSION postgis; CREATE TABLE users(id uuid primary key);CREATE TABLE trips(id uuid,user_id uuid,status text);',
    );
    const adapter = (t) => ({
      query: async (s, args) => (await t.query(s, args)).rows,
      transaction: (fn) => pg.transaction((tx) => fn(adapter(tx))),
    });
    const db = adapter(pg);
    await new Migration().up(db);
    const con = new (Object.values(require(root + 'database/migrations/1794618000011-RoadConsensus.js'))[0])();
    await con.up(db);
    const users = Array.from({ length: 6 }, uuid),
      trips = users.map(() => uuid());
    for (const [i, u] of users.entries()) {
      await db.query('insert into users values($1)', [u]);
      await db.query("insert into trips values($1,$2,'active')", [trips[i], u]);
    }
    const service = new RoadService(db, { get: (k) => ({ ROAD_MEMORY_ENABLED: 'true', ROAD_REVIEWERS: users[5] })[k] });
    service.catalog = { check: async () => ({ state: 'review', osm: 'miss', mapillary: 'miss' }) };
    const x = { consent: true, kind: 'stop', at: Date.now(), lat: 10.78, lng: 106.67, heading: 359, accuracy: 5 };
    const vote = (i, fields = {}) => service.observe(users[i], { ...x, id: uuid(), tripId: trips[i], ...fields });
    const near = async () => (await service.nearby(users[4], { ...x, tripId: trips[4] })).length;
    await assert.rejects(vote(0, { consent: false }), (e) => e.status === 400);
    const first = await vote(0);
    const status = () => service.status(users[0], first.id);
    assert.equal(first.required, 4);
    assert.equal(first.votes, 1);
    await vote(0, { id: first.id });
    await vote(0);
    for (const props of [{ heading: 179 }, { kind: 'light' }, { lat: 10.781 }])
      assert.equal((await vote(1, props)).votes, 1);
    assert.equal((await status()).votes, 1);
    await vote(1, { heading: 1 });
    await vote(2);
    assert.equal(await near(), 0);
    const last = await vote(3);
    assert.equal(last.state, 'approved');
    assert.equal(await near(), 1);
    assert.equal((await status()).trust, 10);
    console.log('PASS 4 accounts, repeated account, idempotency, heading wrap, opposite lane, kind, distance, trust');
    await service.withdraw(users[3], last.id);
    assert.equal(await near(), 0);
    assert.equal((await status()).trust, 0);
    const decision = { owner: users[1], id: (await vote(1, { lat: 10.79 })).id, approve: true };
    await assert.rejects(service.review(users[5], decision), (e) => e.status === 403);
    await service.review(users[5], { ...decision, approve: false });
    console.log('PASS withdrawal, rejection and manual bypass blocked');
    for (let j = 1; j <= 8; j++) {
      for (let i = 0; i < 4; i++) {
        await db.query("update road_observations set created_at=now()-interval '5 minutes'");
        await vote(i, { lat: 10.8 + j * 0.001 });
      }
    }
    assert.equal((await status()).trust, 80);
    const trust = await vote(0, { lat: 10.784 });
    assert.equal(trust.required, 3);
    assert.equal((await vote(2, { lat: 10.784 })).state, 'review');
    assert.equal((await vote(4, { lat: 10.784 })).state, 'approved');
    assert.equal((await status()).trust, 80);
    await service.withdraw(users[0], trust.id);
    assert.equal((await vote(1, { lat: 10.784 })).required, 4);
    assert.equal(await near(), 0);
    await db.query("update road_observations set expires_at=now()-interval '1 second' where user_id=$1", [users[3]]);
    assert.equal((await status()).trust, 0);
    console.log('PASS 8 verified landmarks unlock 3 accounts, no circular credit, founder withdrawal and expiry');
    await con.down(db);
    await con.up(db);
    console.log('PASS reversible migration');
  } finally {
    await pg.close();
  }
}
main().catch((e) => {
  console.error(e.message, e.stack.slice(0, 400));
  process.exitCode = 1;
});
