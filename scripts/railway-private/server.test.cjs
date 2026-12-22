'use strict';

const assert = require('node:assert/strict');
const { once } = require('node:events');
const { test } = require('node:test');
const http = require('node:http');
const { makeServer } = require('./server.cjs');

test('public sign-in replaces the access code and authenticates HERE and private data', async t => {
  const origin = 'https://example.test';
  let lastClientIp;
  const backend = http.createServer(async (req, res) => {
    lastClientIp = req.headers['x-forwarded-for'];
    let body = '';
    for await (const chunk of req) body += chunk;
    if (req.url === '/api/nano/voice-v13') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      return res.end('{"clips":{}}');
    }
    const success = req.url === '/api/auth/login' ? body === 'valid-test-credentials'
      : req.headers.authorization === 'Bearer test-token';
    res.writeHead(success ? 200 : 401);
    res.end();
  }).listen(0, '127.0.0.1');
  await once(backend, 'listening');
  t.after(() => backend.close());
  const server = makeServer(origin, 'd'.repeat(64), {
    request: async () => ({ status: 200, type: 'image/png', body: Buffer.from('fixture') }),
  }, async () => true, backend.address().port);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const port = server.address().port;
  function request(path, options = {}, body) {
    return new Promise((resolve, reject) => {
      const req = http.request({
        hostname: '127.0.0.1', port, path, ...options,
        headers: { Host: 'example.test', ...options.headers },
      }, result => {
        result.resume();
        result.once('end', () => resolve(result));
      });
      req.on('error', reject);
      req.end(body);
    });
  }
  assert.equal((await request('/health', { headers: { Host: 'healthcheck.railway.app' } })).statusCode, 200);
  assert.equal((await request('/health', { headers: { Host: 'foreign.test' } })).statusCode, 403);
  const pack = await request('/api/nano/voice-v13');
  assert.equal(pack.statusCode, 200);
  assert.equal(pack.headers['content-type'], 'application/json');
  assert.equal((await request('/api/nano/voice-v13', {method:'POST'})).statusCode, 401);
  assert.equal((await request('/api/nano/voice-v13?x=1')).statusCode, 401);
  assert.equal((await request('/api/nano/preferences')).statusCode, 401);
  assert.equal((await request('/api/nano/turn', {method:'POST'})).statusCode, 401);
  assert.equal((await request('/api/vehicles')).statusCode, 401);
  assert.equal((await request('/api/vehicles', { headers: { Authorization: 'Bearer test-token' } })).statusCode, 200);
  assert.equal((await request('/api/metrics', { headers: { Authorization: 'Bearer test-token' } })).statusCode, 404);
  assert.equal((await request('/journey-safety.html')).statusCode, 404);
  assert.equal((await request('/here/v3/base')).statusCode, 401);
  assert.equal((await request('/socket.io/?EIO=4&transport=websocket', { headers: {
    Connection: 'Upgrade', Upgrade: 'websocket', Origin: origin,
  } })).statusCode, 403);
  const post = { method: 'POST', headers: { Origin: origin, 'X-Real-IP': '192.0.2.11', 'X-Forwarded-For': '192.0.2.12' } };
  assert.equal((await request('/_access', post)).statusCode, 404);
  const rejected = await request('/api/auth/login', post);
  assert.equal(rejected.statusCode, 401);
  assert.equal(rejected.headers['set-cookie'], undefined);
  const signed = await request('/api/auth/login', { ...post, headers: { ...post.headers, 'Content-Length': '22' } }, 'valid-test-credentials');
  assert.equal(signed.statusCode, 200);
  assert.equal(lastClientIp, '192.0.2.11');
  const cookie = signed.headers['set-cookie'][0];
  assert.match(cookie, /^__Host-novaway-map=.*Max-Age=3600; Secure; HttpOnly; SameSite=Strict; Path=\/$/);
  const value = cookie.split(';')[0];
  assert.equal((await request('/here/v3/base', { headers: { Cookie: value } })).statusCode, 200);
  assert.equal((await request('/here/v3/base', { headers: { Cookie: value + 'x' } })).statusCode, 401);
  assert.equal((await request('/here/v3/base', { headers: { Cookie: value, Origin: 'https://malicious.example' } })).statusCode, 403);
  const closed = await request('/_session', { method: 'DELETE', headers: { Origin: origin, Cookie: value } });
  assert.equal(closed.statusCode, 204);
  assert.match(closed.headers['set-cookie'][0], /novaway-map=; Max-Age=0/);
});
