// Isolated local integration runner. Never accepts an existing application DB.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const { Client } = require('pg');
const { DataSource } = require('typeorm');
const root = path.resolve(__dirname, '..');
const results = [];
async function check(name, work) {
  try { await work(); results.push({ name, actual: 'PASS' }); }
  catch(e){results.push({name,actual:'FAIL'});console.error('Failed check:',name);throw e;}
  finally{fs.writeFileSync(path.join(process.env.QA_EVIDENCE_DIR,'results.partial.json'),JSON.stringify(results,null,2));}
}

async function main() {
  if (!process.env.QA_PG_URL || !process.env.QA_EVIDENCE_DIR) throw Error('QA_PG_URL and QA_EVIDENCE_DIR required');
  const adminUrl = new URL(process.env.QA_PG_URL);
  if (!['localhost', '127.0.0.1'].includes(adminUrl.hostname) || adminUrl.port !== '5433') throw Error('Only isolated compose QA on loopback:5433');
  const dir = path.resolve(process.env.QA_EVIDENCE_DIR);
  fs.mkdirSync(dir, { recursive: true });
  const dbName = 'novaway_qa_vehicle_' + crypto.randomBytes(6).toString('hex');
  const marker = crypto.randomUUID();
  fs.writeFileSync(path.join(dir, 'manifest.json'), JSON.stringify({ database: dbName, marker, created_at: new Date().toISOString(), purpose: 'synthetic access QA', retained_for_review: true }, null, 2), { flag: 'wx' });
  const admin = new Client({ connectionString: adminUrl.href });
  await admin.connect();
  assert.equal((await admin.query('SELECT 1 FROM pg_database WHERE datname=$1', [dbName])).rowCount, 0);
  await admin.query('CREATE DATABASE ' + dbName);
  await admin.end();
  adminUrl.pathname = '/' + dbName;
  const sql = new Client({ connectionString: adminUrl.href });
  await sql.connect();
  await sql.query('CREATE TABLE qa_target_marker (id text PRIMARY KEY)');
  await sql.query('INSERT INTO qa_target_marker VALUES($1)', [marker]);
  assert.equal((await sql.query('SELECT id FROM qa_target_marker')).rows[0].id, marker);
  const migrations = new DataSource({ type: 'postgres', url: adminUrl.href, migrations: [path.join(root, 'dist/database/migrations/*.js')] });
  await migrations.initialize(); await migrations.runMigrations(); await migrations.destroy();
  process.chdir(fs.mkdtempSync(path.join(os.tmpdir(), 'novaway-qa-')));
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: adminUrl.href, JWT_SECRET: crypto.randomBytes(32).toString('hex'),
    VEHICLE_ACCESS_ENABLED: 'true', LOCAL_FACE_ENABLED: 'false', ACCOUNT_PROFILE_ENABLED: 'false', REQUIRE_LOCAL_DRIVER_MATCH: 'false',
    VEHICLE_ACCESS_ENCRYPTION_KEY: crypto.randomBytes(32).toString('hex'),
    BIOMETRIC_PROVIDER: 'mock', ROUTING_PROVIDER: 'mock', WEB_ORIGIN: 'http://localhost:5173' });
  if(process.argv.includes('--journey'))Object.assign(process.env,{LOCAL_FACE_ENABLED:'true',LOCAL_FACE_ENCRYPTION_KEY:crypto.randomBytes(32).toString('hex'),LOCAL_FACE_PYTHON:process.env.QA_DOCUMENT_PYTHON,LOCAL_FACE_MODELS_DIR:process.env.QA_FACE_MODELS,LOCAL_FACE_WORKER:path.resolve(root,'../../tools/local-face-worker/worker.py')});
  const { NestFactory } = require('@nestjs/core');
  const { ValidationPipe } = require('@nestjs/common');
  const { AppModule } = require(path.join(root, 'dist/app.module.js'));
  const { HttpExceptionFilter } = require(path.join(root, 'dist/common/filters/http-exception.filter.js'));
  let app;
  if(process.argv.includes('--journey')){
    const {Test}=require('@nestjs/testing');
    const {FaceExtractor}=require(path.join(root,'dist/driver-identity/local-face-extractor.js'));
    const module=await Test.createTestingModule({imports:[AppModule]}).overrideProvider(FaceExtractor).useValue({extract:async()=>{const descriptor=Buffer.alloc(512);descriptor.writeFloatLE(1);return descriptor;}}).compile();
    app=module.createNestApplication({logger:false});
  }else app=await NestFactory.create(AppModule,{logger:false});
  app.setGlobalPrefix('api');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
  app.useGlobalFilters(new HttpExceptionFilter());
  app.enableCors({origin:['http://127.0.0.1:5175','http://localhost:5175']});
  await app.listen(0, '127.0.0.1');
  const base = await app.getUrl();
  async function api(user, method, route, body, expected = 200) {
    const response = await fetch(base + '/api' + route, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: 'Bearer ' + user.token } : {}) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const text = await response.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
    assert([].concat(expected).includes(response.status), `${method} ${route}: expected ${expected}, received ${response.status} (${data?.error_code || 'unexpected'})`);
    if (route.startsWith('/connections') && response.ok) assert.equal(response.headers.get('cache-control'), 'no-store');
    return data;
  }
  let browserAccounts,completed=false;
  try {
    const users = [];
    for (const role of ['owner', 'driver', 'other', 'reviewer']) {
      const email = `qa-${role}-${crypto.randomBytes(4).toString('hex')}@example.com`;
      const password = crypto.randomBytes(16).toString('hex');
      const account = await api(null, 'POST', '/auth/register', { email, password }, 201);
      const login = await api(null, 'POST', '/auth/login', { email, password });
      users.push({ id: account.id, email, password, token: login.access_token });
    }
    const [a, b, c] = users;
    browserAccounts=users;
    let cardA, cardB, request;
    await check('JWT required', () => api(null, 'GET', '/connections', undefined, 401));
    await check('Account QR is indirect, unique and contains no profile', async () => {
      cardA = await api(a, 'GET', '/connections/me'); cardB = await api(b, 'GET', '/connections/me');
      assert.match(cardA.account_id, /^nwu_[a-f0-9]{36}$/); assert.notEqual(cardA.account_id, cardB.account_id);
      assert.deepEqual(Object.keys(cardA).sort(), ['account_id', 'discoverable', 'public_name', 'qr_payload']);
      assert.equal(cardA.qr_payload.kind, 'novaway-account'); assert.equal(cardA.qr_payload.code, cardA.account_id);
    });
    await check('Exact email lookup, not phone or partial search', async () => {
      assert.equal((await api(a, 'POST', '/connections/search', { query: b.email })).account_id, cardB.account_id);
      await api(a, 'POST', '/connections/search', { query: b.email.slice(0, 6) }, 400);
      await api(a, 'POST', '/connections/search', { query: '+84900000000' }, 400);
      await api(a, 'POST', '/connections/search', { query: a.email }, 404);
    });
    await check('Privacy toggle hides email but not deliberately shared account QR', async () => {
      await api(b, 'PATCH', '/connections/me', { public_name: 'Tài xế QA', discoverable: false });
      await api(a, 'POST', '/connections/search', { query: b.email }, 404);
      assert.equal((await api(a, 'POST', '/connections/search', { query: cardB.account_id })).public_name, 'Tài xế QA');
    });
    await check('Request is pending; reverse request cannot auto-accept', async () => {
      request = await api(a, 'POST', '/connections/requests', { account_id: cardB.account_id }, 201);
      await api(b, 'POST', '/connections/requests', { account_id: cardA.account_id }, 409);
      assert.equal((await api(a, 'GET', '/connections')).friends.length, 0);
    });
    await check('Only recipient can accept; no client-supplied actor', async () => {
      await api(a, 'POST', `/connections/requests/${request.id}/reply`, { decision: 'accept' }, 404);
      await api(c, 'POST', `/connections/requests/${request.id}/reply`, { decision: 'accept' }, 404);
      await api(b, 'POST', `/connections/requests/${request.id}/reply`, { decision: 'accept', actor: a.id }, 400);
      const reply=await api(b, 'POST', `/connections/requests/${request.id}/reply`, { decision: 'accept' });
      assert.equal(reply.state,'accepted');assert.equal(reply.id,request.id);assert(reply.updated_at);
      assert.equal((await api(a, 'GET', '/connections')).friends.length, 1);
      assert.equal((await api(c, 'GET', '/connections')).friends.length, 0);
    });
    await check('Block is bilateral; unblock does not restore friendship', async () => {
      await api(b, 'POST', '/connections/blocks', { account_id: cardA.account_id }, 204);
      await api(a, 'POST', '/connections/search', { query: cardB.account_id }, 404);
      assert.equal((await api(a, 'GET', '/connections')).friends.length, 0);
      await api(b, 'DELETE', '/connections/blocks/' + cardA.account_id, undefined, 204);
      assert.equal((await api(a, 'GET', '/connections')).friends.length, 0);
    });
    await check('Migrations and default handles persisted in PostgreSQL', async () => {
      const rows = await sql.query('SELECT COUNT(DISTINCT public_handle)::int AS n FROM users'); assert.equal(rows.rows[0].n, 4);
      assert.equal((await sql.query('SELECT state FROM account_connections')).rows[0].state, 'rejected');
    });
    if(process.argv.includes('--discovery')) await require('./verify-vehicle-discovery.cjs')({app,api,check,sql,users,root});
    if(process.argv.includes('--agreements')) await require('./verify-vehicle-agreements.cjs')({app,api,check,sql,users,root});
    if(process.argv.includes('--journey')) await require('./verify-vehicle-journey.cjs')({app,api,check,sql,users,root});
    completed=true;
  } finally {
    if(process.env.QA_BROWSER_RUNTIME==='true'&&browserAccounts&&completed){
      fs.writeFileSync(path.join(dir,'browser-qa-session.json'),JSON.stringify({api_url:base+'/api',accounts:browserAccounts},null,2),{flag:'wx'});
    }else await app.close();
    await sql.end();
  }
  fs.writeFileSync(path.join(dir, 'results.json'), JSON.stringify({ evidence: 'real PostgreSQL + compiled Nest HTTP, synthetic accounts', checks: results }, null, 2));
  console.log(`${results.length}/${results.length} integration checks PASS; isolated DB retained for review`);
  if(process.env.QA_BROWSER_RUNTIME==='true')console.log('Synthetic QA HTTP runtime retained for browser verification.');
}
main().catch(e => { console.error('Vehicle access integration failed:',e.code==='ERR_ASSERTION'?e.message.slice(0,300):e.code||'unavailable'); process.exitCode = 1; });
