import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { runMigrations } from '../db/migrate';
import { runSeed } from '../db/seed';
import { pool } from '../db/pool';
import { createApp } from '../app';
import {
  formatStartsAtForInput,
  getPublishedEventById,
  listPublishedEvents,
  parsePriceToCents,
  parseStartsAt,
  updateEvent,
} from '../services/events';

let server: http.Server;
let baseUrl: string;

async function loginAs(email: string, password: string): Promise<string> {
  const res = await fetch(`${baseUrl}/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ email, password }),
    redirect: 'manual',
  });
  assert.equal(res.status, 303);
  const cookie = res.headers.get('set-cookie')?.split(';')[0];
  assert.ok(cookie, `Expected session cookie for ${email}`);
  return cookie;
}

function futureInputDate(daysAhead = 7): string {
  const future = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return formatStartsAtForInput(future);
}

function pastInputDate(daysAgo = 1): string {
  const past = new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
  return formatStartsAtForInput(past);
}

const runTag = `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;

test.before(async () => {
  await runMigrations();
  await runSeed();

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

test('unit: parsePriceToCents accepts valid BRL formats and rejects <= 0 or invalid', () => {
  assert.equal(parsePriceToCents('100'), 10000);
  assert.equal(parsePriceToCents('100.00'), 10000);
  assert.equal(parsePriceToCents('100,00'), 10000);
  assert.equal(parsePriceToCents('1.200,50'), 120050);
  assert.equal(parsePriceToCents('150,5'), 15050);
  assert.equal(parsePriceToCents('0'), null);
  assert.equal(parsePriceToCents('0,00'), null);
  assert.equal(parsePriceToCents('-10,00'), null);
  assert.equal(parsePriceToCents('abc'), null);
  assert.equal(parsePriceToCents('10.999'), null);
});

test('unit: parseStartsAt and formatStartsAtForInput handle America/Sao_Paulo and R01 future check', () => {
  const futureStr = futureInputDate(10);
  const parsed = parseStartsAt(futureStr);
  assert.ok(parsed instanceof Date);
  assert.equal(formatStartsAtForInput(parsed), futureStr);

  const isoFuture = new Date(Date.now() + 86_400_000).toISOString();
  assert.ok(parseStartsAt(isoFuture) instanceof Date);

  assert.equal(parseStartsAt(pastInputDate(1)), null);
  assert.equal(parseStartsAt('2027-02-30T20:00'), null);
  assert.equal(parseStartsAt('invalid'), null);
});

test('IT-F02-01 & IT-F02-02: create draft event, reject past date, manage URL, and explicit publish', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');

  // Organizer panel renders link to /organizer/events/new
  const panelRes = await fetch(`${baseUrl}/organizer`, {
    headers: { Cookie: orgACookie },
  });
  assert.equal(panelRes.status, 200);
  const panelHtml = await panelRes.text();
  assert.match(panelHtml, /\/organizer\/events\/new/);

  // Reject past date (R01)
  const pastEventName = `Show Passado ${runTag}`;
  const pastRes = await fetch(`${baseUrl}/organizer/events`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: pastEventName,
      startsAt: pastInputDate(1),
      location: 'Bar Ontem',
      capacity: '10',
      price: '100,00',
    }),
    redirect: 'manual',
  });
  assert.equal(pastRes.status, 400);
  const pastHtml = await pastRes.text();
  assert.match(pastHtml, /futuro/i);

  const pastInDb = await pool.query(`SELECT id FROM events WHERE name = $1`, [pastEventName]);
  assert.equal(pastInDb.rows.length, 0);

  // Create valid future event (R01, R02)
  const startsAt = futureInputDate(5);
  const createRes = await fetch(`${baseUrl}/organizer/events`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Show Indie no Bar',
      startsAt,
      location: 'Rua Augusta 123',
      capacity: '2',
      price: '100,00',
    }),
    redirect: 'manual',
  });
  assert.equal(createRes.status, 303);
  const locationHeader = createRes.headers.get('location') ?? '';
  const match = /^\/organizer\/events\/(evt_[a-f0-9]+)$/.exec(locationHeader);
  assert.ok(match, `Expected redirect to /organizer/events/:id, got ${locationHeader}`);
  const eventId = match[1];

  // Verify draft status and not yet published (R02)
  const dbRow = await pool.query<{ status: string; capacity: number; price_cents: number }>(
    `SELECT status, capacity, price_cents FROM events WHERE id = $1`,
    [eventId]
  );
  assert.equal(dbRow.rows[0]?.status, 'draft');
  assert.equal(dbRow.rows[0]?.capacity, 2);
  assert.equal(dbRow.rows[0]?.price_cents, 10000);

  assert.equal(await getPublishedEventById(eventId), null);
  assert.equal((await listPublishedEvents()).some((e) => e.id === eventId), false);

  // Visit dedicated management URL (R04)
  const manageRes = await fetch(`${baseUrl}/organizer/events/${eventId}`, {
    headers: { Cookie: orgACookie },
  });
  assert.equal(manageRes.status, 200);
  const manageHtml = await manageRes.text();
  assert.match(manageHtml, /Show Indie no Bar/);
  assert.match(manageHtml, /rascunho/);
  assert.match(manageHtml, new RegExp(`/organizer/events/${eventId}`));
  assert.match(manageHtml, new RegExp(`/organizer/events/${eventId}/publish`));

  // Publish event explicitly (R02)
  const publishRes = await fetch(`${baseUrl}/organizer/events/${eventId}/publish`, {
    method: 'POST',
    headers: { Cookie: orgACookie },
    redirect: 'manual',
  });
  assert.equal(publishRes.status, 303);
  assert.equal(publishRes.headers.get('location'), `/organizer/events/${eventId}`);

  const publishedEvent = await getPublishedEventById(eventId);
  assert.ok(publishedEvent);
  assert.equal(publishedEvent.status, 'published');
  assert.equal((await listPublishedEvents()).some((e) => e.id === eventId), true);
});

test('IT-F02-03: capacity reduction below occupied seats is rejected; increase & price change preserve existing ticket prices (R03, R05)', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const startsAt = futureInputDate(8);

  const createRes = await fetch(`${baseUrl}/organizer/events`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Workshop TypeScript',
      startsAt,
      location: 'Auditório Central',
      capacity: '2',
      price: '100,00',
    }),
    redirect: 'manual',
  });
  assert.equal(createRes.status, 303);
  const eventId = createRes.headers.get('location')!.split('/').pop()!;

  // Insert 1 confirmed + 1 pending + 1 declined ticket (occupied = 2)
  await pool.query(
    `INSERT INTO tickets (id, code, event_id, buyer_email, channel, status, unit_price_cents, card_last4)
     VALUES
       ($2, $3, $1, 'a@catraca.local', 'partner', 'confirmed', 10000, '0001'),
       ($4, $5, $1, 'b@catraca.local', 'partner', 'pending', 10000, '0003'),
       ($6, $7, $1, 'c@catraca.local', 'partner', 'declined', 10000, '0002')`,
    [
      eventId,
      `tkt_f02_c1_${runTag}`,
      `C1_${runTag}`,
      `tkt_f02_p1_${runTag}`,
      `P1_${runTag}`,
      `tkt_f02_d1_${runTag}`,
      `D1_${runTag}`,
    ]
  );

  // Attempt to reduce capacity from 2 to 1 -> must fail
  const reduceRes = await fetch(`${baseUrl}/organizer/events/${eventId}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Workshop TypeScript',
      startsAt,
      location: 'Auditório Central',
      capacity: '1',
      price: '100,00',
    }),
    redirect: 'manual',
  });
  assert.equal(reduceRes.status, 409);
  const reduceHtml = await reduceRes.text();
  assert.match(reduceHtml, /ocupada/i);

  const afterReject = await pool.query<{ capacity: number }>(
    `SELECT capacity FROM events WHERE id = $1`,
    [eventId]
  );
  assert.equal(afterReject.rows[0]?.capacity, 2);

  // Increase capacity to 3 and update price to 150,00
  const increaseRes = await fetch(`${baseUrl}/organizer/events/${eventId}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Workshop TypeScript Avançado',
      startsAt,
      location: 'Auditório Central',
      capacity: '3',
      price: '150,00',
    }),
    redirect: 'manual',
  });
  assert.equal(increaseRes.status, 303);

  const updatedEvent = await pool.query<{
    name: string;
    capacity: number;
    price_cents: number;
  }>(`SELECT name, capacity, price_cents FROM events WHERE id = $1`, [eventId]);
  assert.equal(updatedEvent.rows[0]?.name, 'Workshop TypeScript Avançado');
  assert.equal(updatedEvent.rows[0]?.capacity, 3);
  assert.equal(updatedEvent.rows[0]?.price_cents, 15000);

  // Existing tickets keep original unit_price_cents = 10000 (R03)
  const ticketsPrice = await pool.query<{ unit_price_cents: number }>(
    `SELECT unit_price_cents FROM tickets WHERE event_id = $1`,
    [eventId]
  );
  assert.ok(ticketsPrice.rows.every((t) => t.unit_price_cents === 10000));

  // Cancelled event cannot be edited (R11)
  const orgRow = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE email = 'org-a@catraca.local'`
  );
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [eventId]);
  await assert.rejects(
    () =>
      updateEvent(orgRow.rows[0].id, eventId, {
        name: 'Tentativa Pós Cancelamento',
        startsAt,
        location: 'Auditório Central',
        capacity: 5,
        price: '200,00',
      }),
    /cancelados/i
  );
});

test('IT-F02-04: strict organizer isolation (Org B, participant, visitor) without data leak (R13)', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const orgBCookie = await loginAs('org-b@catraca.local', 'OrganizadorB123!');
  const partCookie = await loginAs('participante@catraca.local', 'Participante123!');

  const secretEventName = `Evento Secreto Org A ${runTag}`;
  const secretLocation = `Local Confidencial ${runTag}`;
  const startsAt = futureInputDate(12);

  const createRes = await fetch(`${baseUrl}/organizer/events`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: secretEventName,
      startsAt,
      location: secretLocation,
      capacity: '42',
      price: '250,00',
    }),
    redirect: 'manual',
  });
  assert.equal(createRes.status, 303);
  const eventAId = createRes.headers.get('location')!.split('/').pop()!;

  // Org B list does not show Org A's event
  const orgBListRes = await fetch(`${baseUrl}/organizer`, {
    headers: { Cookie: orgBCookie },
  });
  assert.equal(orgBListRes.status, 200);
  const orgBListHtml = await orgBListRes.text();
  assert.equal(orgBListHtml.includes(secretEventName), false);
  assert.equal(orgBListHtml.includes(eventAId), false);

  // Org B direct access GET/POST blocked with 403 and zero data leak
  const orgBGetRes = await fetch(`${baseUrl}/organizer/events/${eventAId}`, {
    headers: { Cookie: orgBCookie },
  });
  assert.equal(orgBGetRes.status, 403);
  const orgBGetHtml = await orgBGetRes.text();
  assert.equal(orgBGetHtml.includes(secretEventName), false);
  assert.equal(orgBGetHtml.includes(secretLocation), false);
  assert.equal(orgBGetHtml.includes('250,00'), false);

  const orgBEditRes = await fetch(`${baseUrl}/organizer/events/${eventAId}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgBCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Hackeado por B',
      startsAt,
      location: 'Outro Local',
      capacity: '10',
      price: '10,00',
    }),
    redirect: 'manual',
  });
  assert.equal(orgBEditRes.status, 403);
  const orgBEditHtml = await orgBEditRes.text();
  assert.equal(orgBEditHtml.includes(secretEventName), false);

  const orgBPublishRes = await fetch(`${baseUrl}/organizer/events/${eventAId}/publish`, {
    method: 'POST',
    headers: { Cookie: orgBCookie },
    redirect: 'manual',
  });
  assert.equal(orgBPublishRes.status, 403);

  // Non-existent event ID also returns 403
  const missingRes = await fetch(`${baseUrl}/organizer/events/evt_inexistente`, {
    headers: { Cookie: orgBCookie },
  });
  assert.equal(missingRes.status, 403);

  // Verify DB unchanged
  const unchanged = await pool.query<{ name: string; status: string }>(
    `SELECT name, status FROM events WHERE id = $1`,
    [eventAId]
  );
  assert.equal(unchanged.rows[0]?.name, secretEventName);
  assert.equal(unchanged.rows[0]?.status, 'draft');

  // Participant blocked with 403 on all organizer routes
  for (const path of [`/organizer`, `/organizer/events/${eventAId}`]) {
    const res = await fetch(`${baseUrl}${path}`, { headers: { Cookie: partCookie } });
    assert.equal(res.status, 403);
    const body = await res.text();
    assert.equal(body.includes(secretEventName), false);
  }

  // Unauthenticated visitor redirected to /login
  for (const path of [`/organizer`, `/organizer/events/${eventAId}`]) {
    const res = await fetch(`${baseUrl}${path}`, { redirect: 'manual' });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('location'), '/login');
  }
});
