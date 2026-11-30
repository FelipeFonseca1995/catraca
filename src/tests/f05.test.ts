import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../app';
import { runMigrations } from '../db/migrate';
import { pool } from '../db/pool';
import { runSeed } from '../db/seed';
import { generateId } from '../lib/security';
import { createEvent, publishEvent } from '../services/events';
import {
  clearPendingGatewayDecisions,
  waitForPendingGatewayDecisions,
} from '../services/gateway';
import { reserveTicket } from '../services/tickets';

const API_KEY = 'catraca-partner-dev-key-2026';

let server: http.Server;
let baseUrl: string;
const createdEventIds: string[] = [];

async function createPublishedEvent(opts?: {
  name?: string;
  capacity?: number;
  priceCents?: number;
}) {
  const created = await createEvent('usr_org_a', {
    name: opts?.name ?? `Evento F05 ${generateId('n')}`,
    startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    location: 'Espaço Catraca',
    capacity: opts?.capacity ?? 5,
    priceCents: opts?.priceCents ?? 10000,
  });
  createdEventIds.push(created.id);
  return publishEvent('usr_org_a', created.id);
}

async function createDraftEvent(opts?: {
  name?: string;
  capacity?: number;
  priceCents?: number;
}) {
  const created = await createEvent('usr_org_a', {
    name: opts?.name ?? `Rascunho F05 ${generateId('n')}`,
    startsAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    location: 'Espaço Catraca',
    capacity: opts?.capacity ?? 5,
    priceCents: opts?.priceCents ?? 10000,
  });
  createdEventIds.push(created.id);
  return created;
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
  if (createdEventIds.length > 0) {
    await pool.query(`DELETE FROM tickets WHERE event_id = ANY($1::text[])`, [
      createdEventIds,
    ]);
    await pool.query(`DELETE FROM events WHERE id = ANY($1::text[])`, [
      createdEventIds,
    ]);
  }
  await new Promise<void>((resolve) => server.close(() => resolve()));
  await pool.end();
});

test('IT-F05-01: rejects missing or invalid X-Api-Key with 401 unauthorized on all 3 routes', async () => {
  const routes: Array<{ method: 'GET' | 'POST'; path: string; body?: string }> = [
    { method: 'GET', path: '/api/partner/events' },
    {
      method: 'POST',
      path: '/api/partner/events/evt_any/purchases',
      body: JSON.stringify({
        buyerEmail: 'partner@catraca.local',
        cardNumber: '4000000000000001',
      }),
    },
    { method: 'GET', path: '/api/partner/tickets/tkt_any' },
  ];

  for (const route of routes) {
    const missingRes = await fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: route.body ? { 'Content-Type': 'application/json' } : undefined,
      body: route.body,
    });
    assert.equal(missingRes.status, 401, `${route.method} ${route.path} missing key`);
    assert.deepEqual(await missingRes.json(), { error: 'unauthorized' });

    const invalidRes = await fetch(`${baseUrl}${route.path}`, {
      method: route.method,
      headers: {
        'X-Api-Key': 'invalid-key',
        ...(route.body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: route.body,
    });
    assert.equal(invalidRes.status, 401, `${route.method} ${route.path} wrong key`);
    assert.deepEqual(await invalidRes.json(), { error: 'unauthorized' });
  }
});

test('IT-F05-02: GET /api/partner/events lists only published non-cancelled events with exact contract fields', async () => {
  const draftEv = await createDraftEvent({
    name: `Draft Oculto ${generateId('d')}`,
    capacity: 10,
    priceCents: 5000,
  });
  const publishedEv = await createPublishedEvent({
    name: `Show Publicado ${generateId('p')}`,
    capacity: 2,
    priceCents: 10000,
  });
  const cancelledEv = await createPublishedEvent({
    name: `Show Cancelado ${generateId('c')}`,
    capacity: 5,
    priceCents: 7500,
  });
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [
    cancelledEv.id,
  ]);

  const res = await fetch(`${baseUrl}/api/partner/events`, {
    headers: { 'X-Api-Key': API_KEY },
  });
  assert.equal(res.status, 200);

  const list = (await res.json()) as Array<{
    id: string;
    name: string;
    startsAt: string;
    priceCents: number;
    availableSeats: number;
  }>;
  assert.ok(Array.isArray(list));
  assert.equal(
    list.some((item) => item.id === draftEv.id),
    false,
    'Draft event must not appear in GET /api/partner/events'
  );
  assert.equal(
    list.some((item) => item.id === cancelledEv.id),
    false,
    'Cancelled event must not appear in GET /api/partner/events'
  );

  const found = list.find((item) => item.id === publishedEv.id);
  assert.ok(found, 'Published event must appear in GET /api/partner/events');
  assert.deepEqual(found, {
    id: publishedEv.id,
    name: publishedEv.name,
    startsAt: publishedEv.startsAt.toISOString(),
    priceCents: 10000,
    availableSeats: 2,
  });
  assert.equal(Number.isNaN(Date.parse(found.startsAt)), false);
});

test('IT-F05-03: strict error ordering 422 -> 404 -> 409 -> 202 and ticket lookup across channels', async () => {
  const draftEv = await createDraftEvent({ capacity: 3, priceCents: 9000 });
  const publishedEv = await createPublishedEvent({ capacity: 1, priceCents: 12000 });
  const cancelledEv = await createPublishedEvent({ capacity: 3, priceCents: 9000 });
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [
    cancelledEv.id,
  ]);

  // 1) 422 invalid_request takes precedence even when event does not exist or is draft
  const invalidPayloads = [
    { buyerEmail: 'partner@catraca.local', cardNumber: '123' },
    { buyerEmail: 'partner@catraca.local', cardNumber: '400000000000000a' },
    { buyerEmail: 'invalid-email', cardNumber: '4000000000000001' },
    { cardNumber: '4000000000000001' },
    { buyerEmail: 'partner@catraca.local' },
    {},
  ];

  for (const targetEventId of ['evt_inexistente', draftEv.id, cancelledEv.id]) {
    for (const payload of invalidPayloads) {
      const res = await fetch(
        `${baseUrl}/api/partner/events/${targetEventId}/purchases`,
        {
          method: 'POST',
          headers: {
            'X-Api-Key': API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );
      assert.equal(res.status, 422);
      assert.deepEqual(await res.json(), { error: 'invalid_request' });
    }
  }

  const malformedJsonRes = await fetch(
    `${baseUrl}/api/partner/events/${publishedEv.id}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: '{"buyerEmail":',
    }
  );
  assert.equal(malformedJsonRes.status, 422);
  assert.deepEqual(await malformedJsonRes.json(), { error: 'invalid_request' });

  // 2) 404 event_not_available for nonexistent, draft, and cancelled events with valid body
  for (const unavailableId of ['evt_inexistente', draftEv.id, cancelledEv.id]) {
    const res = await fetch(
      `${baseUrl}/api/partner/events/${unavailableId}/purchases`,
      {
        method: 'POST',
        headers: {
          'X-Api-Key': API_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          buyerEmail: 'partner@catraca.local',
          cardNumber: '4000000000000001',
        }),
      }
    );
    assert.equal(res.status, 404);
    assert.deepEqual(await res.json(), { error: 'event_not_available' });
  }

  // 3) 202 accepted on published event with capacity
  const okRes = await fetch(
    `${baseUrl}/api/partner/events/${publishedEv.id}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        buyerEmail: 'partner@catraca.local',
        cardNumber: '4000000000000001',
      }),
    }
  );
  assert.equal(okRes.status, 202);
  const createdBody = (await okRes.json()) as {
    ticketId: string;
    code: string;
    status: string;
  };
  assert.ok(createdBody.ticketId);
  assert.match(createdBody.code, /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8}$/);
  assert.equal(createdBody.status, 'pending');

  // 4) 409 sold_out when capacity is exhausted
  const soldOutRes = await fetch(
    `${baseUrl}/api/partner/events/${publishedEv.id}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        buyerEmail: 'partner2@catraca.local',
        cardNumber: '4000000000000001',
      }),
    }
  );
  assert.equal(soldOutRes.status, 409);
  assert.deepEqual(await soldOutRes.json(), { error: 'sold_out' });

  // 5) GET /api/partner/tickets/:ticketId -> 404 for unknown, 200 for partner and vitrine tickets
  const notFoundRes = await fetch(
    `${baseUrl}/api/partner/tickets/tkt_inexistente`,
    { headers: { 'X-Api-Key': API_KEY } }
  );
  assert.equal(notFoundRes.status, 404);
  assert.deepEqual(await notFoundRes.json(), { error: 'ticket_not_found' });

  await waitForPendingGatewayDecisions();

  const partnerLookupRes = await fetch(
    `${baseUrl}/api/partner/tickets/${createdBody.ticketId}`,
    { headers: { 'X-Api-Key': API_KEY } }
  );
  assert.equal(partnerLookupRes.status, 200);
  assert.deepEqual(await partnerLookupRes.json(), {
    ticketId: createdBody.ticketId,
    code: createdBody.code,
    eventId: publishedEv.id,
    status: 'confirmed',
    checkedIn: false,
  });

  // Lookup ticket purchased through vitrine channel
  const vitrineEv = await createPublishedEvent({ capacity: 2, priceCents: 15000 });
  const vitrineTicket = await reserveTicket({
    eventId: vitrineEv.id,
    userId: 'usr_part_seed',
    buyerEmail: 'participante@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });
  await waitForPendingGatewayDecisions();

  const vitrineLookupRes = await fetch(
    `${baseUrl}/api/partner/tickets/${vitrineTicket.id}`,
    { headers: { 'X-Api-Key': API_KEY } }
  );
  assert.equal(vitrineLookupRes.status, 200);
  const vitrineLookup = (await vitrineLookupRes.json()) as {
    ticketId: string;
    code: string;
    eventId: string;
    status: string;
    checkedIn: boolean;
  };
  assert.deepEqual(vitrineLookup, {
    ticketId: vitrineTicket.id,
    code: vitrineTicket.code,
    eventId: vitrineEv.id,
    status: 'confirmed',
    checkedIn: false,
  });
  assert.equal(typeof vitrineLookup.checkedIn, 'boolean');
});

test('IT-F05-04(a): card ending in 0004 occupies seat while pending and frees seat when declined', async () => {
  const event = await createPublishedEvent({
    name: `Slow Decline ${generateId('sd')}`,
    capacity: 1,
    priceCents: 8000,
  });

  const buyRes = await fetch(
    `${baseUrl}/api/partner/events/${event.id}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        buyerEmail: 'slow0004@catraca.local',
        cardNumber: '4000000000000004',
      }),
    }
  );
  assert.equal(buyRes.status, 202);
  const ticketBody = (await buyRes.json()) as {
    ticketId: string;
    code: string;
    status: string;
  };
  assert.equal(ticketBody.status, 'pending');

  // While pending, second purchase is rejected with 409 sold_out
  const blockedRes = await fetch(
    `${baseUrl}/api/partner/events/${event.id}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        buyerEmail: 'second@catraca.local',
        cardNumber: '4000000000000001',
      }),
    }
  );
  assert.equal(blockedRes.status, 409);
  assert.deepEqual(await blockedRes.json(), { error: 'sold_out' });

  await waitForPendingGatewayDecisions();

  const ticketAfterRes = await fetch(
    `${baseUrl}/api/partner/tickets/${ticketBody.ticketId}`,
    { headers: { 'X-Api-Key': API_KEY } }
  );
  assert.equal(ticketAfterRes.status, 200);
  const ticketAfter = (await ticketAfterRes.json()) as { status: string };
  assert.equal(ticketAfter.status, 'declined');

  // Available seat is released back to 1
  const eventsRes = await fetch(`${baseUrl}/api/partner/events`, {
    headers: { 'X-Api-Key': API_KEY },
  });
  assert.equal(eventsRes.status, 200);
  const eventsList = (await eventsRes.json()) as Array<{
    id: string;
    availableSeats: number;
  }>;
  const currentEvent = eventsList.find((e) => e.id === event.id);
  assert.ok(currentEvent);
  assert.equal(currentEvent.availableSeats, 1);

  // Subsequent purchase succeeds
  const retryRes = await fetch(
    `${baseUrl}/api/partner/events/${event.id}/purchases`,
    {
      method: 'POST',
      headers: {
        'X-Api-Key': API_KEY,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        buyerEmail: 'retry@catraca.local',
        cardNumber: '4000000000000001',
      }),
    }
  );
  assert.equal(retryRes.status, 202);
  await waitForPendingGatewayDecisions();
});

test('IT-F05-04(b): 2 rounds of 30 concurrent HTTP POST bursts on capacity-5 events produce exactly 5x 202 and 25x 409', async () => {
  for (let round = 1; round <= 2; round++) {
    const event = await createPublishedEvent({
      name: `HTTP Burst Round ${round} ${generateId('b')}`,
      capacity: 5,
      priceCents: 9500,
    });

    const responses = await Promise.all(
      Array.from({ length: 30 }, (_, idx) =>
        fetch(`${baseUrl}/api/partner/events/${event.id}/purchases`, {
          method: 'POST',
          headers: {
            'X-Api-Key': API_KEY,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            buyerEmail: `burst-${round}-${idx}@catraca.local`,
            cardNumber: '4000000000000001',
          }),
        }).then(async (res) => ({
          status: res.status,
          body: (await res.json()) as Record<string, unknown>,
        }))
      )
    );

    const accepted = responses.filter((r) => r.status === 202);
    const soldOut = responses.filter((r) => r.status === 409);

    assert.equal(
      accepted.length,
      5,
      `Round ${round}: expected 5 responses with 202, got ${accepted.length}`
    );
    assert.equal(
      soldOut.length,
      25,
      `Round ${round}: expected 25 responses with 409, got ${soldOut.length}`
    );

    const ticketIds = new Set(accepted.map((r) => r.body.ticketId));
    const codes = new Set(accepted.map((r) => r.body.code));
    assert.equal(ticketIds.size, 5);
    assert.equal(codes.size, 5);

    for (const item of accepted) {
      assert.equal(item.body.status, 'pending');
    }
    for (const item of soldOut) {
      assert.deepEqual(item.body, { error: 'sold_out' });
    }

    await waitForPendingGatewayDecisions();
  }
});
