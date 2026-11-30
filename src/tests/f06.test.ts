import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../app';
import { runMigrations } from '../db/migrate';
import { pool } from '../db/pool';
import { runSeed } from '../db/seed';
import { generateId } from '../lib/security';
import { getEventDashboard, performCheckIn } from '../services/checkin';
import { EventServiceError, formatStartsAtForInput } from '../services/events';
import {
  clearPendingGatewayDecisions,
  waitForPendingGatewayDecisions,
} from '../services/gateway';
import { getTicketById, reserveTicket } from '../services/tickets';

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

function futureInputDate(daysAhead = 7): string {
  const future = new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
  return formatStartsAtForInput(future);
}

async function createEventInDb(opts: {
  organizerId?: string;
  name?: string;
  capacity?: number;
  priceCents?: number;
  status?: 'draft' | 'published' | 'cancelled';
}): Promise<string> {
  const id = generateId('evt');
  await pool.query(
    `INSERT INTO events (id, organizer_id, name, starts_at, location, capacity, price_cents, status)
     VALUES ($1, $2, $3, NOW() + INTERVAL '7 days', 'Rua Augusta 100', $4, $5, $6)`,
    [
      id,
      opts.organizerId ?? 'usr_org_a',
      opts.name ?? `Evento F06 ${id}`,
      opts.capacity ?? 10,
      opts.priceCents ?? 10000,
      opts.status ?? 'published',
    ]
  );
  createdEventIds.push(id);
  return id;
}

function assertStatValue(html: string, label: string, expectedValue: string): void {
  const escapedLabel = label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const escapedValue = expectedValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(
    `<div class="stat-label">${escapedLabel}</div>\\s*<div class="stat-value">${escapedValue}</div>`
  );
  assert.match(html, pattern, `Expected dashboard stat "${label}" to be "${expectedValue}"`);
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

test('IT-F06-01: check-in evaluates R10 rules in strict priority order', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');

  const eventAId = await createEventInDb({ organizerId: 'usr_org_a', capacity: 10 });
  const eventBId = await createEventInDb({ organizerId: 'usr_org_b', capacity: 10 });

  const ticketB = await reserveTicket({
    eventId: eventBId,
    userId: 'usr_part_seed',
    buyerEmail: 'participante@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });

  const ticketPending = await reserveTicket({
    eventId: eventAId,
    userId: null,
    buyerEmail: 'pending@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000003',
  });

  const ticketDeclined = await reserveTicket({
    eventId: eventAId,
    userId: null,
    buyerEmail: 'declined@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000002',
  });

  const ticketConfirmed = await reserveTicket({
    eventId: eventAId,
    userId: 'usr_part_seed',
    buyerEmail: 'participante@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });

  // Wait for 0001 and 0002 while keeping 0003 pending or manually set statuses cleanly
  await waitForPendingGatewayDecisions();
  // Ensure ticketPending is pending for the test (in case gateway completed 0003 during wait)
  await pool.query(`UPDATE tickets SET status = 'pending' WHERE id = $1`, [ticketPending.id]);

  // (1) Nonexistent code -> Ingresso inválido para este evento
  const resInvalid = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: 'ZZZZZZZZ' }),
  });
  assert.equal(resInvalid.status, 200);
  assert.match(await resInvalid.text(), /Ingresso inválido para este evento/);

  // (1b) Ticket from another organizer's event -> Ingresso inválido para este evento
  const resOtherEvent = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: ticketB.code }),
  });
  assert.equal(resOtherEvent.status, 200);
  assert.match(await resOtherEvent.text(), /Ingresso inválido para este evento/);

  // (2) Pending ticket -> Ingresso não confirmado
  const resPending = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: ticketPending.code }),
  });
  assert.equal(resPending.status, 200);
  assert.match(await resPending.text(), /Ingresso não confirmado/);

  // (2b) Declined ticket -> Ingresso não confirmado
  const resDeclined = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: ticketDeclined.code }),
  });
  assert.equal(resDeclined.status, 200);
  assert.match(await resDeclined.text(), /Ingresso não confirmado/);

  // (3) Confirmed ticket first time (with spaces and lowercase) -> Entrada liberada
  const resFirstCheckin = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: `  ${ticketConfirmed.code.toLowerCase()}  ` }),
  });
  assert.equal(resFirstCheckin.status, 200);
  const firstHtml = await resFirstCheckin.text();
  assert.match(firstHtml, /Entrada liberada/);

  const afterFirst = await getTicketById(ticketConfirmed.id);
  assert.equal(afterFirst?.checkedIn, true);
  assert.ok(afterFirst?.checkedInAt instanceof Date);

  // (4) Same confirmed ticket second time -> Ingresso já utilizado
  const resSecondCheckin = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: ticketConfirmed.code }),
  });
  assert.equal(resSecondCheckin.status, 200);
  assert.match(await resSecondCheckin.text(), /Ingresso já utilizado/);

  // (5) Cancelled event: ticket for that event returns Evento cancelado even before status/checked_in checks,
  // while nonexistent code still returns Ingresso inválido para este evento
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [eventAId]);

  const resCancelledPage = await fetch(`${baseUrl}/organizer/events/${eventAId}`, {
    headers: { Cookie: orgACookie },
  });
  assert.equal(resCancelledPage.status, 200);
  assert.match(await resCancelledPage.text(), /Evento cancelado/);

  const resCancelledValidCode = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: ticketConfirmed.code }),
  });
  assert.equal(resCancelledValidCode.status, 200);
  assert.match(await resCancelledValidCode.text(), /Evento cancelado/);

  const resCancelledPendingCode = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: ticketPending.code }),
  });
  assert.equal(resCancelledPendingCode.status, 200);
  assert.match(await resCancelledPendingCode.text(), /Evento cancelado/);

  const resCancelledInvalidCode = await fetch(`${baseUrl}/organizer/events/${eventAId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: 'ZZZZZZZZ' }),
  });
  assert.equal(resCancelledInvalidCode.status, 200);
  assert.match(await resCancelledInvalidCode.text(), /Ingresso inválido para este evento/);
});

test('IT-F06-02: dashboard consolidates vitrine + API, multi-price revenue (R$ 350,00), check-ins and refunded counts', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const startsAt = futureInputDate(10);

  const eventId = await createEventInDb({
    organizerId: 'usr_org_a',
    name: 'Show Multi Preço',
    capacity: 3,
    priceCents: 10000,
    status: 'published',
  });

  // 1 confirmed via vitrine (R$ 100,00) + 1 confirmed via partner API (R$ 100,00) + 1 declined
  const tktVitrine = await reserveTicket({
    eventId,
    userId: 'usr_part_seed',
    buyerEmail: 'participante@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });
  const tktApi1 = await reserveTicket({
    eventId,
    userId: null,
    buyerEmail: 'api1@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000001',
  });
  await reserveTicket({
    eventId,
    userId: null,
    buyerEmail: 'declined@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000002',
  });

  await waitForPendingGatewayDecisions();

  // Change price to R$ 150,00 via organizer edit endpoint
  const editRes = await fetch(`${baseUrl}/organizer/events/${eventId}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: 'Show Multi Preço',
      startsAt,
      location: 'Rua Augusta 100',
      capacity: '3',
      price: '150,00',
    }),
    redirect: 'manual',
  });
  assert.equal(editRes.status, 303);

  // Sell 1 more ticket via partner API at R$ 150,00 (0001)
  const tktApi2 = await reserveTicket({
    eventId,
    userId: null,
    buyerEmail: 'api2@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000001',
  });
  await waitForPendingGatewayDecisions();

  // Check in 1 ticket (tktVitrine)
  const checkinRes = await fetch(`${baseUrl}/organizer/events/${eventId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: tktVitrine.code }),
  });
  assert.equal(checkinRes.status, 200);
  const checkinHtml = await checkinRes.text();
  assert.match(checkinHtml, /Entrada liberada/);

  // Verify dashboard values in POST response and GET /organizer/events/:id
  for (const html of [
    checkinHtml,
    await (
      await fetch(`${baseUrl}/organizer/events/${eventId}`, {
        headers: { Cookie: orgACookie },
      })
    ).text(),
  ]) {
    assertStatValue(html, 'Confirmados', '3');
    assertStatValue(html, 'Pendentes', '0');
    assertStatValue(html, 'Check-ins', '1');
    assertStatValue(html, 'Vagas disponíveis', '0');
    assertStatValue(html, 'Receita', 'R$ 350,00');
    assertStatValue(html, 'Estornados', '0');
  }

  // Verify ticket checkedIn flags (used by GET /api/partner/tickets/:id)
  assert.equal((await getTicketById(tktVitrine.id))?.checkedIn, true);
  assert.equal((await getTicketById(tktApi1.id))?.checkedIn, false);
  assert.equal((await getTicketById(tktApi2.id))?.checkedIn, false);

  // Verify dashboard service when tickets are refunded and event is cancelled
  await pool.query(`UPDATE tickets SET status = 'refunded' WHERE event_id = $1 AND status = 'confirmed'`, [
    eventId,
  ]);
  await pool.query(`UPDATE events SET status = 'cancelled' WHERE id = $1`, [eventId]);

  const cancelledDashboard = await getEventDashboard(eventId, 3, 'cancelled');
  assert.deepEqual(cancelledDashboard, {
    confirmedCount: 0,
    pendingCount: 0,
    checkInsCount: 0,
    refundedCount: 3,
    revenueCents: 0,
    availableSeats: 0,
  });
});

test('IT-F06-03: blocks capacity reduction below occupied seats and enforces strict R13 isolation on panel & check-in', async () => {
  const orgACookie = await loginAs('org-a@catraca.local', 'OrganizadorA123!');
  const orgBCookie = await loginAs('org-b@catraca.local', 'OrganizadorB123!');
  const partCookie = await loginAs('participante@catraca.local', 'Participante123!');
  const startsAt = futureInputDate(14);

  const secretName = `Evento Privado F06 ${Date.now()}`;
  const eventId = await createEventInDb({
    organizerId: 'usr_org_a',
    name: secretName,
    capacity: 3,
    priceCents: 10000,
    status: 'published',
  });

  const tktConfirmed = await reserveTicket({
    eventId,
    userId: 'usr_part_seed',
    buyerEmail: 'participante@catraca.local',
    channel: 'vitrine',
    cardNumber: '4000000000000001',
  });
  await waitForPendingGatewayDecisions();

  const tktPending = await reserveTicket({
    eventId,
    userId: null,
    buyerEmail: 'pending-f06@catraca.local',
    channel: 'partner',
    cardNumber: '4000000000000003',
  });
  await waitForPendingGatewayDecisions();
  // Ensure second ticket stays pending during assertion
  await pool.query(`UPDATE tickets SET status = 'pending' WHERE id = $1`, [tktPending.id]);

  // Attempt to reduce capacity from 3 to 1 (2 occupied) -> rejected 409 and dashboard still rendered
  const reduceRes = await fetch(`${baseUrl}/organizer/events/${eventId}/edit`, {
    method: 'POST',
    headers: {
      Cookie: orgACookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({
      name: secretName,
      startsAt,
      location: 'Rua Augusta 100',
      capacity: '1',
      price: '100,00',
    }),
    redirect: 'manual',
  });
  assert.equal(reduceRes.status, 409);
  const reduceHtml = await reduceRes.text();
  assert.match(reduceHtml, /ocupada/i);
  assertStatValue(reduceHtml, 'Confirmados', '1');
  assertStatValue(reduceHtml, 'Pendentes', '1');
  assertStatValue(reduceHtml, 'Vagas disponíveis', '1');

  // Organizer B blocked from GET panel and POST check-in (R13)
  const orgBPanel = await fetch(`${baseUrl}/organizer/events/${eventId}`, {
    headers: { Cookie: orgBCookie },
  });
  assert.equal(orgBPanel.status, 403);
  assert.equal((await orgBPanel.text()).includes(secretName), false);

  const orgBCheckin = await fetch(`${baseUrl}/organizer/events/${eventId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: orgBCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: tktConfirmed.code }),
  });
  assert.equal(orgBCheckin.status, 403);
  assert.equal((await orgBCheckin.text()).includes(secretName), false);

  await assert.rejects(
    () => performCheckIn('usr_org_b', eventId, tktConfirmed.code),
    (err: unknown) =>
      err instanceof EventServiceError && err.code === 'FORBIDDEN' && err.statusCode === 403
  );

  // Participant blocked from GET panel and POST check-in (R13)
  const partPanel = await fetch(`${baseUrl}/organizer/events/${eventId}`, {
    headers: { Cookie: partCookie },
  });
  assert.equal(partPanel.status, 403);

  const partCheckin = await fetch(`${baseUrl}/organizer/events/${eventId}/checkin`, {
    method: 'POST',
    headers: {
      Cookie: partCookie,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: new URLSearchParams({ code: tktConfirmed.code }),
  });
  assert.equal(partCheckin.status, 403);

  // Unauthenticated visitor redirected to /login
  const anonCheckin = await fetch(`${baseUrl}/organizer/events/${eventId}/checkin`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code: tktConfirmed.code }),
    redirect: 'manual',
  });
  assert.equal(anonCheckin.status, 303);
  assert.equal(anonCheckin.headers.get('location'), '/login');

  // Ticket remains unchecked after all unauthorized attempts
  const unchangedTicket = await getTicketById(tktConfirmed.id);
  assert.equal(unchangedTicket?.checkedIn, false);
});
