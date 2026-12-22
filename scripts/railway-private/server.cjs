'use strict';

const { createReadStream, readFileSync, statSync, existsSync } = require('node:fs');
const { createHmac, timingSafeEqual } = require('node:crypto');
const { spawn, spawnSync } = require('node:child_process');
const http = require('node:http');
const { isIP } = require('node:net');
const path = require('node:path');

const repo = path.resolve(__dirname, '../..');
const backendPort = 3001;
const routePort = 5173;
const staticDir = path.join(repo, 'apps/web/dist');
const mapCookie = '__Host-novaway-map';
const lifetime = 60 * 60;
const mime = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

function setting(name, format) {
  const value = process.env[name];
  if (!value || (format && !format.test(value))) throw new Error('Missing or invalid ' + name);
  return value;
}
function same(left, right) {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
function send(res, status, body = '', headers = {}) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'same-origin',
    ...headers,
  });
  res.end(body);
}

function proxy(req, res, port, passHeaders, onSuccess) {
  const headers = { host: '127.0.0.1:' + port };
  for (const field of passHeaders) {
    if (req.headers[field]) headers[field] = req.headers[field];
  }
  const clientIp = req.headers['x-real-ip'];
  if (typeof clientIp === 'string' && isIP(clientIp)) headers['x-forwarded-for'] = clientIp;
  const upstream = http.request({
    hostname: '127.0.0.1', port, path: req.url, method: req.method, headers, timeout: 35000,
  }, result => {
    const returned = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
    for (const field of ['content-type', 'content-length', 'retry-after']) {
      if (result.headers[field]) returned[field] = result.headers[field];
    }
    if (result.statusCode === 200 && onSuccess) returned['Set-Cookie'] = onSuccess();
    res.writeHead(result.statusCode, returned);
    result.pipe(res);
  });
  upstream.on('timeout', () => upstream.destroy());
  upstream.on('error', () => res.headersSent ? res.destroy() : send(res, 503, 'Dịch vụ NovaWay đang khởi động.'));
  req.on('aborted', () => upstream.destroy());
  res.on('close', () => { if (!res.writableEnded) upstream.destroy(); });
  req.pipe(upstream);
}

function makeServer(origin, key, here, backendReady, apiPort = backendPort) {
  const signature = value => createHmac('sha256', key).update(origin + '|map|' + value).digest('base64url');
  const now = () => Math.floor(Date.now() / 1000);
  const cookie = (value, age) => mapCookie + '=' + value +
    '; Max-Age=' + age + '; Secure; HttpOnly; SameSite=Strict; Path=/';
  const valid = req => {
    const entry = (req.headers.cookie || '').split(/;\s*/).find(x => x.startsWith(mapCookie + '='));
    const value = entry?.slice(mapCookie.length + 1) || '';
    const match = /^(\d{10})\.([A-Za-z0-9_-]{43})$/.exec(value);
    return !!match && Number(match[1]) > now() && Number(match[1]) <= now() + lifetime &&
      same(match[2], signature(match[1]));
  };
  const originHost = new URL(origin).host;

  const server = http.createServer({ requestTimeout: 40000, headersTimeout: 10000 }, async (req, res) => {
    try {
      if (req.url === '/health' && req.method === 'GET' &&
          [originHost, 'healthcheck.railway.app'].includes(req.headers.host)) {
        const ready = await backendReady();
        return send(res, ready ? 200 : 503, ready ? '{"status":"ok"}' : '{"status":"starting"}',
          { 'Content-Type': 'application/json' });
      }
      if (req.headers.host !== originHost || (req.headers.origin && req.headers.origin !== origin)) return send(res, 403);
      const target = new URL(req.url, origin);
      if (target.origin !== origin) return send(res, 403);
      const route = decodeURIComponent(target.pathname);
      if (route === '/_access') return send(res, 404);
      if (route === '/_session' && req.method === 'DELETE') return send(res, 204, '', { 'Set-Cookie': cookie('', 0) });
      if (route.startsWith('/api/')) {
        if (/^\/api\/(?:health|metrics)(?:\/|$)/.test(route)) return send(res, 404);
        const login = req.method === 'POST' && route === '/api/auth/login';
        const register = req.method === 'POST' && route === '/api/auth/register';
        const voicePack = req.method === 'GET' && req.url === '/api/nano/voice-v13';
        if (!login && !register && !voicePack && !/^Bearer [A-Za-z0-9_.-]+$/.test(req.headers.authorization || '')) return send(res, 401);
        return proxy(req, res, apiPort, ['content-type', 'content-length', 'authorization', 'origin', 'accept'],
          login ? () => { const expires = now() + lifetime; return cookie(expires + '.' + signature(expires), lifetime); } : undefined);
      }
      if (route.startsWith('/here/v3/') && req.method === 'GET') return valid(req) ? await serveHere(req, res, here) : send(res, 401);
      if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405);
      if (/^\/(?:api|here|socket\.io|qa-data)(?:\/|$)/.test(route) || route.startsWith('/_')
        || (route.endsWith('.html') && route !== '/index.html')) return send(res, 404);
      const candidate = path.resolve(staticDir, '.' + route);
      if (candidate !== staticDir && !candidate.startsWith(staticDir + path.sep)) return send(res, 403);
      const file = path.extname(candidate) ? candidate : path.join(staticDir, 'index.html');
      if (path.extname(file) === '.map' || !existsSync(file) || !statSync(file).isFile()) return send(res, 404);
      res.writeHead(200, {
        'Content-Type': mime[path.extname(file)] || 'application/octet-stream',
        'Content-Length': statSync(file).size,
        'Cache-Control': 'private, no-store',
        'Permissions-Policy': 'camera=(self), geolocation=(self), microphone=(self), on-device-speech-recognition=(self)',
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'Referrer-Policy': 'same-origin',
      });
      if (req.method === 'HEAD') return res.end();
      createReadStream(file).on('error', () => res.destroy()).pipe(res);
    } catch {
      if (!res.headersSent) send(res, 400);
      else res.destroy();
    }
  });

  server.on('upgrade', (req, socket, head) => {
    if (req.headers.host !== originHost || req.headers.origin !== origin || !valid(req) ||
        !req.url.startsWith('/socket.io/?') || req.headers.upgrade?.toLowerCase() !== 'websocket') {
      return socket.end('HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n');
    }
    const headers = {
      host: '127.0.0.1:' + backendPort, origin, connection: 'Upgrade', upgrade: 'websocket',
    };
    for (const field of ['sec-websocket-key', 'sec-websocket-version', 'sec-websocket-extensions', 'sec-websocket-protocol']) {
      if (req.headers[field]) headers[field] = req.headers[field];
    }
    const upstream = http.request({ hostname: '127.0.0.1', port: apiPort, path: req.url, headers });
    upstream.once('upgrade', (result, peer, pending) => {
      const lines = [];
      for (let index = 0; index < result.rawHeaders.length; index += 2) {
        lines.push(result.rawHeaders[index] + ': ' + result.rawHeaders[index + 1]);
      }
      socket.write('HTTP/1.1 101 Switching Protocols\r\n' + lines.join('\r\n') + '\r\n\r\n');
      if (pending.length) socket.write(pending);
      if (head.length) peer.write(head);
      socket.on('error', () => peer.destroy());
      peer.on('error', () => socket.destroy());
      socket.pipe(peer).pipe(socket);
    });
    upstream.once('response', result => { result.resume(); socket.destroy(); });
    upstream.once('error', () => socket.destroy());
    socket.once('close', () => upstream.destroy());
    upstream.end();
  });
  return server;
}

async function serveHere(req, res, here, internalToken) {
  const result = await here.request(req.url, { internalToken });
  const headers = {};
  if (result.type) headers['Content-Type'] = result.type;
  if (result.body) headers['Content-Length'] = result.body.length;
  if (result.maxAge > 0) headers['Cache-Control'] = 'private, max-age=' + result.maxAge;
  if (result.budgetExhausted) headers['X-NovaWay-Budget-Exhausted'] = '1';
  send(res, result.status, result.body || '', headers);
}

function listen(server, port, host) {
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, host, resolve);
  });
}

async function boot() {
  const { createGateway, upgradeHereBudget } = require('../../apps/backend/dist/navigation/here-budget-gateway');
  const origin = process.env.NOVAWAY_PUBLIC_ORIGIN || 'https://' + setting('RAILWAY_PUBLIC_DOMAIN');
  if (!/^https:\/\/[a-z0-9.-]+(?::[0-9]+)?$/.test(origin)) throw new Error('Invalid public HTTPS origin');
  const port = Number(setting('PORT', /^\d{2,5}$/));
  const cookieKey = setting('NOVAWAY_ACCESS_KEY', /^[0-9a-f]{64}$/);
  const ledgerDir = setting('RAILWAY_VOLUME_MOUNT_PATH');
  if (!path.isAbsolute(ledgerDir) || !statSync(ledgerDir).isDirectory()) throw new Error('Missing HERE budget volume');
  const ledgerFile = path.join(ledgerDir, 'novaway-here-budget.json');
  const key = setting('HERE_SERVER_API_KEY');
  if (process.env.NOVAWAY_UPGRADE_HERE_LEDGER === 'true') {
    const ledger = JSON.parse(readFileSync(ledgerFile, 'utf8'));
    if (ledger.version === 1) {
      if (ledger.navUsed !== 20) throw new Error('HERE upgrade requires an exhausted V1 navigation allowance');
      upgradeHereBudget({ key, ledgerFile, expectedUsed: ledger.used, expectedNavUsed: 20 });
      console.info('HERE ledger upgrade completed; existing usage preserved.');
    }
  }
  const token = createHmac('sha256', cookieKey).update('here-private-gateway').digest('hex');
  const here = createGateway({
    key,
    ledgerFile,
    initialize: !existsSync(ledgerFile) && process.env.NOVAWAY_INITIALIZE_HERE_LEDGER === 'true',
    internalToken: token,
    trafficSignsEnabled: process.env.NOVAWAY_HERE_SIGNS_ENABLED === 'true',
  });
  const env = {
    ...process.env,
    NODE_ENV: 'development', BIND_HOST: '127.0.0.1', PORT: String(backendPort), WEB_ORIGIN: origin,
    NOVAWAY_RAILWAY_PROXY: 'true',
    DATABASE_URL: setting('DATABASE_URL'), JWT_SECRET: setting('JWT_SECRET', /^[0-9a-f]{64}$/),
    JWT_EXPIRES_IN: '1h', ROUTING_PROVIDER: 'mock',
    LOCAL_NAVIGATION_ENABLED: 'true', LOCAL_NAVIGATION_GATEWAY_TOKEN: token,
    LOCAL_FACE_ENABLED: 'true', REQUIRE_LOCAL_DRIVER_MATCH: 'true',
    LOCAL_FACE_ENCRYPTION_KEY: setting('LOCAL_FACE_ENCRYPTION_KEY', /^[0-9a-f]{64}$/),
    LOCAL_FACE_KEY_ID: 'railway-4g-v1', LOCAL_FACE_PYTHON: '/opt/novaway-python/bin/python',
    LOCAL_FACE_WORKER: path.join(repo, 'tools/local-face-worker/worker.py'),
    LOCAL_FACE_MODELS_DIR: path.join(__dirname, 'models'),
    ACCOUNT_PROFILE_ENABLED: 'true',
    ACCOUNT_PROFILE_ENCRYPTION_KEY: setting('ACCOUNT_PROFILE_ENCRYPTION_KEY', /^[0-9a-f]{64}$/),
    VEHICLE_ACCESS_ENABLED: 'true',
    VEHICLE_ACCESS_ENCRYPTION_KEY: setting('VEHICLE_ACCESS_ENCRYPTION_KEY', /^[0-9a-f]{64}$/),
    VEHICLE_DOCUMENT_PYTHON: '/opt/novaway-python/bin/python',
    VEHICLE_DOCUMENT_WORKER: path.join(repo, 'tools/local-document-worker/worker.py'),
  };
  // The web access and HERE credentials belong only to the outer gateway.
  delete env.HERE_SERVER_API_KEY;
  delete env.NOVAWAY_ACCESS_CODE;
  delete env.NOVAWAY_ACCESS_KEY;
  delete env.NOVAWAY_DATABASE_ADMIN_URL;

  const route = http.createServer((req, res) => {
    if (req.method !== 'GET' || !req.url.startsWith('/here/navigation/')) return send(res, 404);
    serveHere(req, res, here, req.headers['x-novaway-navigation']).catch(() => send(res, 503));
  });
  let backend;
  let server;
  function stop() {
    server?.close();
    route.close();
    backend?.kill('SIGTERM');
    here.close();
  }
  try {
    await listen(route, routePort, '127.0.0.1');
    const { initializeDatabase } = require('./database.cjs');
    await initializeDatabase(env.DATABASE_URL, process.env.NOVAWAY_DATABASE_ADMIN_URL);
    // A new private database is migrated before the external listener opens.
    const api = path.join(repo, 'apps/backend');
    const migration = spawnSync(process.execPath, ['node_modules/typeorm/cli.js', '-d', 'dist/database/data-source.js', 'migration:run'], {
      cwd: api, env, stdio: ['ignore', 'ignore', 'ignore'], timeout: 120000,
    });
    if (migration.status !== 0) throw new Error('Private PostGIS migration failed');
    backend = spawn(process.execPath, ['dist/main.js'], { cwd: api, env, stdio: 'inherit' });
    backend.once('error', () => { stop(); process.exitCode = 1; });
    backend.once('exit', code => { stop(); process.exitCode = code ?? 1; });
    const readiness = async () => {
      try {
        const result = await fetch('http://127.0.0.1:' + backendPort + '/health', { signal: AbortSignal.timeout(3000) });
        const status = await result.json();
        return result.ok && status.status === 'ok' && status.database?.status === 'ok';
      } catch { return false; }
    };
    server = makeServer(origin, cookieKey, here, readiness);
    await listen(server, port, '0.0.0.0');
    process.once('SIGTERM', stop);
    process.once('SIGINT', stop);
  } catch (error) {
    stop();
    throw error;
  }
}

if (require.main === module) {
  boot().catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { makeServer };
