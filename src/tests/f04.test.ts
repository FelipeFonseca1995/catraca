import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { runMigrations } from '../db/migrate';
import { runSeed } from '../db/seed';
import { pool } from '../db/pool';
import { createApp } from '../app';
import { formatStartsAtForInput } from '../services/events';
import {
  clearPendingGatewayDecisions,
  waitForPendingGatewayDecisions,
} from '../services/gateway';
import { ticketStatusLabel } from '../routes/vitrine';

let server: http.Server;
let baseUrl: string;

const runTag = `${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
const createdEventIds: string[] = [];
const createdUserIds: string[] = [];

function futureInputDate(daysAhead = 10): string {
  const future = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return formatStartsAtForInput(future);
}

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

async function createOrganizerEvent(
  orgCookie: string,
  opts: {
    name: string;
    location?: string;
    capacity: number;
    price: string;
    publish?: boolean;
    startsAt?: string;
  }
): Promise<{ eventId: string; startsAt: string }> {
  const startsAt = opts.startsAt ?? futureInputDate(10);
  const location = opts.location ?? 'Casa de Shows Catraca';

  const createRes = await fetch(`${baseUrl}/organizer/events`, {
    method: 'POST',
    headers: {
      Cookie: orgCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: opts.name,
      startsAt,
      location,
      capacity: String(opts.capacity),
      price: opts.price,
    }),
    redirect: 'manual',
  });
  assert.equal(createRes.status, 303);
  const eventId = createRes.headers.get('location')!.split('/').pop()!;
  createdEventIds.push(eventId);

  if (opts.publish) {
    const pubRes = await fetch(`${baseUrl}/organizer/events/${eventId}/publish`, {
      method: 'POST',
      headers: { Cookie: orgCookie },
      redirect: 'manual',
    });
    assert.equal(pubRes.status, 303);
  }

  return { eventId, startsAt };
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
  if (createdUserIds.length > 0) {
    await pool.query(`DELETE FROM sessions WHERE user_id = ANY($1::text[])`, [
      createdUserIds,
    ]);
    await pool.query(`DELETE FROM users WHERE id = ANY($1::text[])`, [
      createdUserIds,
    ]);
  }
  await pool.end();
});

test('unit: ticketStatusLabel maps all ticket statuses to Portuguese labels', () => {
  assert.equal(ticketStatusLabel('pending'), 'pendente');
  assert.equal(ticketStatusLabel('confirmed'), 'confirmado');
  assert.equal(ticketStatusLabel('declined'), 'recusado');
  assert.equal(ticketStatusLabel('cancelled'), 'cancelado');
  assert.equal(ticketStatusLabel('refunded'), 'estornado');
});

test('IT-F04-01: vitrine shows only published and non-cancelled events', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');

  const draftName = `Rascunho Secreto F04 ${runTag}`;
  const pubName = `Show Publicado F04 ${runTag}`;
  const cancelledName = `Show Cancelado F04 ${runTag}`;

  const { eventId: draftId } = await createOrganizerEvent(orgACookie, {
    name: draftName,
    location: `Local Draft ${runTag}`,
    capacity: 10,
    price: '90,00',
    publish: false,
  });

  const { eventId: pubId } = await createOrganizerEvent(orgACookie, {
    name: pubName,
    location: `Teatro Central ${runTag}`,
    capacity: 5,
    price: '100,00',
    publish: true,
  });

  const { eventId: cancelledId } = await createOrganizerEvent(orgACookie, {
    name: cancelledName,
    location: `Local Cancelado ${runTag}`,
    capacity: 10,
    price: '120,00',
    publish: true,
  });
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [
    cancelledId,
  ]);

  // Visitor accesses GET / unauthenticated
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();

  assert.equal(homeHtml.includes(pubName), true);
  assert.equal(homeHtml.includes('R$ 100,00'), true);
  assert.equal(homeHtml.includes(`/events/${pubId}`), true);
  assert.equal(homeHtml.includes(draftName), false);
  assert.equal(homeHtml.includes(draftId), false);
  assert.equal(homeHtml.includes(cancelledName), false);
  assert.equal(homeHtml.includes(cancelledId), false);

  // Draft, cancelled and non-existent event pages return 404 without leaking data
  for (const hidden of [
    { id: draftId, name: draftName },
    { id: cancelledId, name: cancelledName },
    { id: 'evt_inexistente_f04', name: 'Inexistente' },
  ]) {
    const res = await fetch(`${baseUrl}/events/${hidden.id}`);
    assert.equal(res.status, 404);
    const html = await res.text();
    assert.equal(html.includes(hidden.name), false);
  }

  // Published event page shows details and /login link for visitor
  const detailRes = await fetch(`${baseUrl}/events/${pubId}`);
  assert.equal(detailRes.status, 200);
  const detailHtml = await detailRes.text();
  assert.equal(detailHtml.includes(pubName), true);
  assert.equal(detailHtml.includes('R$ 100,00'), true);
  assert.match(detailHtml, /href="\/login"/);
  assert.equal(detailHtml.includes(`/events/${pubId}/buy`), false);
});

test('IT-F04-02: participant registers, buys via vitrine, sees pendente -> confirmado with code in /my-tickets', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const eventName = `Meetup Checkout F04 ${runTag}`;

  const { eventId } = await createOrganizerEvent(orgACookie, {
    name: eventName,
    location: `Espaço Tech ${runTag}`,
    capacity: 4,
    price: '75,00',
    publish: true,
  });

  // Register new participant
  const buyerEmail = `buyer-f04-${runTag}@catraca.local`;
  const registerRes = await fetch(`${baseUrl}/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      name: 'Comprador Teste',
      email: buyerEmail,
      password: 'SenhaForte123!',
    }),
    redirect: 'manual',
  });
  assert.equal(registerRes.status, 303);
  const participantCookie = registerRes.headers.get('set-cookie')?.split(';')[0];
  assert.ok(participantCookie, 'Expected session cookie after register');

  const userRow = await pool.query<{ id: string }>(
    `SELECT id FROM users WHERE email = $1`,
    [buyerEmail]
  );
  const buyerId = userRow.rows[0].id;
  createdUserIds.push(buyerId);

  // Protection checks: unauthenticated -> 303 /login, organizer -> 403
  const anonTicketsRes = await fetch(`${baseUrl}/my-tickets`, {
    redirect: 'manual',
  });
  assert.equal(anonTicketsRes.status, 303);
  assert.equal(anonTicketsRes.headers.get('location'), '/login');

  const orgTicketsRes = await fetch(`${baseUrl}/my-tickets`, {
    headers: { Cookie: orgACookie },
  });
  assert.equal(orgTicketsRes.status, 403);

  const orgBuyRes = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000001' }),
    redirect: 'manual',
  });
  assert.equal(orgBuyRes.status, 403);

  // Participant views detail page with purchase form
  const detailRes = await fetch(`${baseUrl}/events/${eventId}`, {
    headers: { Cookie: participantCookie },
  });
  assert.equal(detailRes.status, 200);
  const detailHtml = await detailRes.text();
  assert.match(detailHtml, new RegExp(`action="/events/${eventId}/buy"`));
  assert.match(detailHtml, /name="cardNumber"/);

  // Invalid card returns 400 and creates no ticket
  const badCardRes = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: participantCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '1234' }),
    redirect: 'manual',
  });
  assert.equal(badCardRes.status, 400);

  // Valid purchase with 0001 redirects immediately (< 1s) without waiting for gateway (R06)
  const startMs = Date.now();
  const buyRes = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: participantCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000001' }),
    redirect: 'manual',
  });
  const elapsedMs = Date.now() - startMs;
  assert.equal(buyRes.status, 303);
  assert.equal(buyRes.headers.get('location'), '/my-tickets');
  assert.ok(elapsedMs < 1000, `Checkout took ${elapsedMs}ms (>= 1000ms)`);

  // Immediately inspect /my-tickets -> pendente + 8-char code
  const myTicketsBeforeRes = await fetch(`${baseUrl}/my-tickets`, {
    headers: { Cookie: participantCookie },
  });
  assert.equal(myTicketsBeforeRes.status, 200);
  const myTicketsBeforeHtml = await myTicketsBeforeRes.text();
  assert.equal(myTicketsBeforeHtml.includes(eventName), true);
  assert.equal(myTicketsBeforeHtml.includes('pendente'), true);

  const codeMatch = /<code>([ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{8})<\/code>/.exec(
    myTicketsBeforeHtml
  );
  assert.ok(codeMatch, 'Expected 8-character ticket code in /my-tickets');
  const ticketCode = codeMatch[1];

  // Another participant does not see this ticket
  const seedPartCookie = await loginAs(
    'participante@catraca.local',
    'Participante123!'
  );
  const otherTicketsRes = await fetch(`${baseUrl}/my-tickets`, {
    headers: { Cookie: seedPartCookie },
  });
  assert.equal(otherTicketsRes.status, 200);
  const otherTicketsHtml = await otherTicketsRes.text();
  assert.equal(otherTicketsHtml.includes(ticketCode), false);

  // Wait for gateway confirmation (0001) and reload /my-tickets
  await waitForPendingGatewayDecisions();

  const myTicketsAfterRes = await fetch(`${baseUrl}/my-tickets`, {
    headers: { Cookie: participantCookie },
  });
  assert.equal(myTicketsAfterRes.status, 200);
  const myTicketsAfterHtml = await myTicketsAfterRes.text();
  assert.equal(myTicketsAfterHtml.includes(eventName), true);
  assert.equal(myTicketsAfterHtml.includes('confirmado'), true);
  assert.equal(myTicketsAfterHtml.includes(ticketCode), true);
});

test('IT-F04-03: sold out event displays Ingressos esgotados, returns 409, and releases seat after decline', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const partCookie = await loginAs(
    'participante@catraca.local',
    'Participante123!'
  );

  const eventName = `Show Lotação 1 F04 ${runTag}`;
  const { eventId } = await createOrganizerEvent(orgACookie, {
    name: eventName,
    location: `Porão Cultural ${runTag}`,
    capacity: 1,
    price: '80,00',
    publish: true,
  });

  // Fill the single seat with slow-decline card 0004 (600-800ms under GATEWAY_DELAY_SCALE=0.02)
  const buySlowRes = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: partCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000004' }),
    redirect: 'manual',
  });
  assert.equal(buySlowRes.status, 303);

  // While pending (availableSeats = 0): vitrine and event page show Ingressos esgotados
  const homeSoldOutRes = await fetch(`${baseUrl}/`);
  assert.equal(homeSoldOutRes.status, 200);
  const homeSoldOutHtml = await homeSoldOutRes.text();
  const cardStart = homeSoldOutHtml.indexOf(eventName);
  assert.ok(cardStart !== -1, 'Event should appear on vitrine');
  const cardSlice = homeSoldOutHtml.slice(cardStart, cardStart + 600);
  assert.equal(cardSlice.includes('Ingressos esgotados'), true);

  const detailSoldOutRes = await fetch(`${baseUrl}/events/${eventId}`, {
    headers: { Cookie: partCookie },
  });
  assert.equal(detailSoldOutRes.status, 200);
  const detailSoldOutHtml = await detailSoldOutRes.text();
  assert.equal(detailSoldOutHtml.includes('Ingressos esgotados'), true);
  assert.equal(detailSoldOutHtml.includes(`/events/${eventId}/buy`), false);

  // Attempting to buy while sold out returns 409 with Ingressos esgotados
  const secondBuyRes = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: partCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000001' }),
    redirect: 'manual',
  });
  assert.equal(secondBuyRes.status, 409);
  const secondBuyHtml = await secondBuyRes.text();
  assert.equal(secondBuyHtml.includes('Ingressos esgotados'), true);

  // Wait for gateway decision (declined)
  await waitForPendingGatewayDecisions();

  // Ticket appears as recusado in /my-tickets
  const myTicketsRes = await fetch(`${baseUrl}/my-tickets`, {
    headers: { Cookie: partCookie },
  });
  assert.equal(myTicketsRes.status, 200);
  const myTicketsHtml = await myTicketsRes.text();
  assert.equal(myTicketsHtml.includes(eventName), true);
  assert.equal(myTicketsHtml.includes('recusado'), true);

  // Seat is released on vitrine
  const homeAfterRes = await fetch(`${baseUrl}/`);
  assert.equal(homeAfterRes.status, 200);
  const homeAfterHtml = await homeAfterRes.text();
  const cardAfterStart = homeAfterHtml.indexOf(eventName);
  assert.ok(cardAfterStart !== -1);
  const cardAfterSlice = homeAfterHtml.slice(cardAfterStart, cardAfterStart + 600);
  assert.equal(cardAfterSlice.includes('Ingressos esgotados'), false);

  const detailAfterRes = await fetch(`${baseUrl}/events/${eventId}`, {
    headers: { Cookie: partCookie },
  });
  assert.equal(detailAfterRes.status, 200);
  const detailAfterHtml = await detailAfterRes.text();
  assert.equal(detailAfterHtml.includes('Ingressos esgotados'), false);
  assert.equal(detailAfterHtml.includes(`/events/${eventId}/buy`), true);
});

test('IT-F04-04: price update in organizer reflects on vitrine and next purchase while preserving prior ticket price', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const partCookie = await loginAs(
    'participante@catraca.local',
    'Participante123!'
  );

  const eventName = `Festival Preço F04 ${runTag}`;
  const location = `Palco Principal ${runTag}`;
  const { eventId, startsAt } = await createOrganizerEvent(orgACookie, {
    name: eventName,
    location,
    capacity: 5,
    price: '100,00',
    publish: true,
  });

  // First purchase at R$ 100,00
  const buy1Res = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: partCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000001' }),
    redirect: 'manual',
  });
  assert.equal(buy1Res.status, 303);

  // Organizer updates price from R$ 100,00 to R$ 150,00
  const editRes = await fetch(`${baseUrl}/organizer/events/${eventId}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: eventName,
      startsAt,
      location,
      capacity: '5',
      price: '150,00',
    }),
    redirect: 'manual',
  });
  assert.equal(editRes.status, 303);

  // Vitrine reflects R$ 150,00
  const homeRes = await fetch(`${baseUrl}/`);
  assert.equal(homeRes.status, 200);
  const homeHtml = await homeRes.text();
  const cardStart = homeHtml.indexOf(eventName);
  assert.ok(cardStart !== -1);
  const cardSlice = homeHtml.slice(cardStart, cardStart + 600);
  assert.equal(cardSlice.includes('R$ 150,00'), true);
  assert.equal(cardSlice.includes('R$ 100,00'), false);

  // Second purchase at R$ 150,00
  const buy2Res = await fetch(`${baseUrl}/events/${eventId}/buy`, {
    method: 'POST',
    headers: {
      Cookie: partCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ cardNumber: '4000000000000001' }),
    redirect: 'manual',
  });
  assert.equal(buy2Res.status, 303);

  await waitForPendingGatewayDecisions();

  const dbTickets = await pool.query<{ unit_price_cents: number; status: string }>(
    `SELECT unit_price_cents, status
     FROM tickets
     WHERE event_id = $1
     ORDER BY created_at ASC`,
    [eventId]
  );
  assert.equal(dbTickets.rows.length, 2);
  assert.equal(dbTickets.rows[0].unit_price_cents, 10000);
  assert.equal(dbTickets.rows[0].status, 'confirmed');
  assert.equal(dbTickets.rows[1].unit_price_cents, 15000);
  assert.equal(dbTickets.rows[1].status, 'confirmed');
});
