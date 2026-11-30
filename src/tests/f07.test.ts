import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../app';
import { runMigrations } from '../db/migrate';
import { pool } from '../db/pool';
import { runSeed } from '../db/seed';
import { formatStartsAtForInput } from '../services/events';
import {
  clearPendingGatewayDecisions,
  waitForPendingGatewayDecisions,
} from '../services/gateway';

const PARTNER_KEY = 'catraca-partner-dev-key-2026';

let server: http.Server;
let baseUrl: string;
const createdEventIds: string[] = [];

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

function futureInputDate(daysAhead = 14): string {
  const future = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return formatStartsAtForInput(future);
}

async function createAndPublishEvent(
  orgCookie: string,
  name: string,
  capacity: number,
  price: string
): Promise<string> {
  const createRes = await fetch(`${baseUrl}/organizer/events`, {
    method: 'POST',
    headers: {
      Cookie: orgCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name,
      startsAt: futureInputDate(),
      location: 'Teatro Central',
      capacity: String(capacity),
      price,
    }),
    redirect: 'manual',
  });
  assert.equal(createRes.status, 303);
  const eventId = createRes.headers.get('location')!.split('/').pop()!;
  createdEventIds.push(eventId);

  const pubRes = await fetch(`${baseUrl}/organizer/events/${eventId}/publish`, {
    method: 'POST',
    headers: { Cookie: orgCookie },
    redirect: 'manual',
  });
  assert.equal(pubRes.status, 303);
  return eventId;
}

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
  clearPendingGatewayDecisions();
  await new Promise<void>((resolve) => server.close(() => resolve()));

  if (createdEventIds.length > 0) {
    await pool.query(`DELETE FROM tickets WHERE event_id = ANY($1::text[])`, [
      createdEventIds,
    ]);
    await pool.query(`DELETE FROM events WHERE id = ANY($1::text[])`, [
      createdEventIds,
    ]);
  }
  await pool.end();
});

test('IT-F07-01, IT-F07-02 & IT-F07-03: irreversible cancellation, <10s refund/cancel, late gateway immunity, vitrine/API/check-in/panel', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const orgBCookie = await loginAs('org-b@catraca.local', 'OrganizadorB123!');
  const partCookie = await loginAs(
    'participante@catraca.local',
    'Participante123!'
  );

  const eventName = `Evento Cancelamento F07 ${Date.now()}`;
  const e3 = await createAndPublishEvent(orgACookie, eventName, 5, '50,00');

  // Organizer B cannot cancel Organizer A's event (R13)
  const forbiddenCancel = await fetch(`${baseUrl}/organizer/events/${e3}/cancel`, {
    method: 'POST',
    headers: { Cookie: orgBCookie },
    redirect: 'manual',
  });
  assert.equal(forbiddenCancel.status, 403);

  // Also test vitrine purchase with 0001 (confirmed) and partner purchase with 0003 (slow approve)
  const vitrineBuy = await fetch(`${baseUrl}/events/${e3}/buy`, {
    method: 'POST',
    headers: {
      Cookie: partCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000001' }),
    redirect: 'manual',
  });
  assert.equal(vitrineBuy.status, 303);

  // Wait for 0001 vitrine purchase to confirm (fast under GATEWAY_DELAY_SCALE=0.02)
  await waitForPendingGatewayDecisions();

  // Now create slow 0003 purchase (T5) via Partner API and fast 0001 purchase (T6) via Partner API
  const t5Res = await fetch(`${baseUrl}/api/partner/events/${e3}/purchases`, {
    method: 'POST',
    headers: {
      'X-Api-Key': PARTNER_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      buyerEmail: 't5@example.com',
      cardNumber: '4000000000000003',
    }),
  });
  assert.equal(t5Res.status, 202);
  const t5 = (await t5Res.json()) as { ticketId: string; code: string; status: string };
  assert.equal(t5.status, 'pending');

  const t6Res = await fetch(`${baseUrl}/api/partner/events/${e3}/purchases`, {
    method: 'POST',
    headers: {
      'X-Api-Key': PARTNER_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      buyerEmail: 't6@example.com',
      cardNumber: '4000000000000001',
    }),
  });
  assert.equal(t6Res.status, 202);
  const t6 = (await t6Res.json()) as { ticketId: string; code: string; status: string };

  // Poll until T6 becomes confirmed while T5 is still pending
  let t6Confirmed = false;
  for (let i = 0; i < 40; i++) {
    const check = await fetch(`${baseUrl}/api/partner/tickets/${t6.ticketId}`, {
      headers: { 'X-Api-Key': PARTNER_KEY },
    });
    const body = (await check.json()) as { status: string };
    if (body.status === 'confirmed') {
      t6Confirmed = true;
      break;
    }
    await new Promise((r) => setTimeout(r, 20));
  }
  assert.equal(t6Confirmed, true, 'T6 should confirm quickly');

  const t5BeforeCancel = (await (
    await fetch(`${baseUrl}/api/partner/tickets/${t5.ticketId}`, {
      headers: { 'X-Api-Key': PARTNER_KEY },
    })
  ).json()) as { status: string };
  assert.equal(t5BeforeCancel.status, 'pending');

  // Cancel E3 while T5 is still pending
  const cancelRes = await fetch(`${baseUrl}/organizer/events/${e3}/cancel`, {
    method: 'POST',
    headers: { Cookie: orgACookie },
    redirect: 'manual',
  });
  assert.equal(cancelRes.status, 303);

  // Immediately verify T5 -> cancelled and T6 -> refunded
  const t5AfterCancel = (await (
    await fetch(`${baseUrl}/api/partner/tickets/${t5.ticketId}`, {
      headers: { 'X-Api-Key': PARTNER_KEY },
    })
  ).json()) as { status: string };
  assert.equal(t5AfterCancel.status, 'cancelled');

  const t6AfterCancel = (await (
    await fetch(`${baseUrl}/api/partner/tickets/${t6.ticketId}`, {
      headers: { 'X-Api-Key': PARTNER_KEY },
    })
  ).json()) as { status: string };
  assert.equal(t6AfterCancel.status, 'refunded');

  // Wait for T5's late 0003 gateway decision to finish and verify T5 stays cancelled (R11)
  await waitForPendingGatewayDecisions();

  const t5AfterLateGateway = (await (
    await fetch(`${baseUrl}/api/partner/tickets/${t5.ticketId}`, {
      headers: { 'X-Api-Key': PARTNER_KEY },
    })
  ).json()) as { status: string };
  assert.equal(t5AfterLateGateway.status, 'cancelled');

  // E3 cannot be edited or republished (R11)
  const editAttempt = await fetch(`${baseUrl}/organizer/events/${e3}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Tentativa Edit',
      startsAt: futureInputDate(),
      location: 'Outro Local',
      capacity: '10',
      price: '99,00',
    }),
  });
  assert.equal(editAttempt.status, 409);

  const publishAttempt = await fetch(`${baseUrl}/organizer/events/${e3}/publish`, {
    method: 'POST',
    headers: { Cookie: orgACookie },
  });
  assert.equal(publishAttempt.status, 409);

  // Vitrine & /my-tickets & Partner API effects
  const vitrineHtml = await (await fetch(`${baseUrl}/`)).text();
  assert.equal(vitrineHtml.includes(eventName), false);

  const detailCancelled = await fetch(`${baseUrl}/events/${e3}`);
  assert.equal(detailCancelled.status, 404);

  const myTicketsHtml = await (
    await fetch(`${baseUrl}/my-tickets`, { headers: { Cookie: partCookie } })
  ).text();
  assert.equal(myTicketsHtml.includes(eventName), true);
  assert.equal(myTicketsHtml.includes('estornado'), true);

  const partnerEvents = (await (
    await fetch(`${baseUrl}/api/partner/events`, {
      headers: { 'X-Api-Key': PARTNER_KEY },
    })
  ).json()) as Array<{ id: string }>;
  assert.equal(
    partnerEvents.some((ev) => ev.id === e3),
    false
  );

  const buyCancelledApi = await fetch(
    `${baseUrl}/api/partner/events/${e3}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': PARTNER_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        buyerEmail: 'late@example.com',
        cardNumber: '4000000000000001',
      }),
    }
  );
  assert.equal(buyCancelledApi.status, 404);
  assert.deepEqual(await buyCancelledApi.json(), {
    error: 'event_not_available',
  });

  // Check-in returns Evento cancelado for valid code of E3 (R10)
  const checkinRes = await fetch(`${baseUrl}/organizer/events/${e3}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: t6.code }),
  });
  assert.equal(checkinRes.status, 200);
  const checkinHtml = await checkinRes.text();
  assert.equal(checkinHtml.includes('Evento cancelado'), true);

  // Dashboard metrics after cancellation: Confirmados 0, Pendentes 0, Check-ins 0, Vagas disponíveis 0, Receita R$ 0,00, Estornados 2 (vitrine + T6)
  assert.match(checkinHtml, /Confirmados<\/div>\s*<div class="stat-value">0<\/div>/);
  assert.match(checkinHtml, /Pendentes<\/div>\s*<div class="stat-value">0<\/div>/);
  assert.match(checkinHtml, /Check-ins<\/div>\s*<div class="stat-value">0<\/div>/);
  assert.match(checkinHtml, /Vagas disponíveis<\/div>\s*<div class="stat-value">0<\/div>/);
  assert.match(checkinHtml, /Receita<\/div>\s*<div class="stat-value">R\$ 0,00<\/div>/);
  assert.match(checkinHtml, /Estornados<\/div>\s*<div class="stat-value">2<\/div>/);
  assert.equal(checkinHtml.includes('/edit"'), false);
});
