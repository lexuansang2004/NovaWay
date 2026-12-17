'use strict';

const path = require('node:path');
const { createRequire } = require('node:module');

const backendRequire = createRequire(path.resolve(__dirname, '../../apps/backend/package.json'));
const expectedRole = 'novaway_4g_user';
const expectedDatabase = 'novaway_4g';

async function initializeDatabase(databaseUrl, adminUrl) {
  const target = new URL(databaseUrl);
  if (target.username !== expectedRole || target.pathname !== '/' + expectedDatabase ||
      !/^[0-9a-f]{64}$/.test(target.password)) throw new Error('Unexpected private database configuration');
  if (!adminUrl) return;

  const admin = new URL(adminUrl);
  if (admin.hostname !== target.hostname || admin.port !== target.port ||
      admin.username === expectedRole || admin.pathname === target.pathname) {
    throw new Error('Private database provisioner target did not match');
  }
  const { Client } = backendRequire('pg');
  const main = new Client({ connectionString: admin.toString(), connectionTimeoutMillis: 8000 });
  try {
    await main.connect();
    // Hold the same lock across role and database creation, which cannot run in a transaction.
    await main.query("SELECT pg_advisory_lock(hashtext('novaway-4g-bootstrap'))");
    const role = await main.query('SELECT 1 FROM pg_roles WHERE rolname=$1', [expectedRole]);
    if (!role.rowCount) await main.query("CREATE ROLE novaway_4g_user LOGIN PASSWORD '" + target.password + "'");
    const db = await main.query(
      'SELECT pg_get_userbyid(datdba) AS owner FROM pg_database WHERE datname=$1', [expectedDatabase],
    );
    if (!db.rowCount) {
      await main.query('CREATE DATABASE novaway_4g OWNER novaway_4g_user');
    } else if (db.rows[0].owner !== expectedRole) {
      throw new Error('Existing private database has an unexpected owner');
    }
    const provision = new URL(admin);
    provision.pathname = '/' + expectedDatabase;
    const tenant = new Client({ connectionString: provision.toString(), connectionTimeoutMillis: 8000 });
    try {
      await tenant.connect();
      await tenant.query('CREATE EXTENSION IF NOT EXISTS postgis');
    } finally { await tenant.end(); }
  } catch {
    // Connection errors can include credentials or values from SQL. Keep them out of cloud logs.
    throw new Error('Private PostGIS initialization failed');
  } finally { await main.end(); }
}
module.exports = { initializeDatabase };
