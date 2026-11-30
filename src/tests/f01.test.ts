import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { runMigrations } from '../db/migrate';
import { runSeed } from '../db/seed';
import { pool } from '../db/pool';
import { createApp } from '../app';

let server: http.Server;
let baseUrl: string;

test.before(async () => {
  await runMigrations();
  await runSeed();
  await runSeed(); // idempotency check
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
});

test('health endpoint returns ok', async () => {
  const res = await fetch(`${baseUrl}/health`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.deepEqual(data, { status: 'ok' });
});

test('seed accounts exist and can login; participant cannot access /organizer', async () => {
  const resOrg = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: 'org-a@catraca.local',
      password: 'OrganizadorA123!',
    }),
    redirect: 'manual',
  });
  assert.equal(resOrg.status, 303);
  assert.equal(resOrg.headers.get('location'), '/organizer');

  const resPart = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      email: 'participante@catraca.local',
      password: 'Participante123!',
    }),
    redirect: 'manual',
  });
  assert.equal(resPart.status, 303);
  const partCookie = resPart.headers.get('set-cookie')?.split(';')[0] ?? '';

  const blocked = await fetch(`${baseUrl}/organizer`, {
    headers: { Cookie: partCookie },
  });
  assert.equal(blocked.status, 403);
});

test('partner API key middleware rejects missing or wrong key with 401 unauthorized', async () => {
  const noKey = await fetch(`${baseUrl}/api/partner/ping`);
  assert.equal(noKey.status, 401);
  assert.deepEqual(await noKey.json(), { error: 'unauthorized' });

  const badKey = await fetch(`${baseUrl}/api/partner/ping`, {
    headers: { 'X-Api-Key': 'wrong' },
  });
  assert.equal(badKey.status, 401);
  assert.deepEqual(await badKey.json(), { error: 'unauthorized' });

  const goodKey = await fetch(`${baseUrl}/api/partner/ping`, {
    headers: { 'X-Api-Key': 'catraca-partner-dev-key-2026' },
  });
  assert.equal(goodKey.status, 200);
});
