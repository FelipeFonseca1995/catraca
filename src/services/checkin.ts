import { pool, withTransaction } from '../db/pool';
import { EventServiceError, EventStatus } from './events';

export interface CheckInResult {
  ok: boolean;
  message: string;
}

export interface EventDashboard {
  confirmedCount: number;
  pendingCount: number;
  checkInsCount: number;
  refundedCount: number;
  revenueCents: number;
  availableSeats: number;
}

interface EventLockRow {
  id: string;
  organizer_id: string;
  status: EventStatus;
}

interface TicketLockRow {
  id: string;
  status: string;
  checked_in: boolean;
}

interface DashboardRow {
  confirmed_count: number;
  pending_count: number;
  check_ins_count: number;
  refunded_count: number;
  revenue_cents: string | number;
}

export async function performCheckIn(
  organizerId: string,
  eventId: string,
  rawCode: string
): Promise<CheckInResult> {
  const code = String(rawCode ?? '').trim().toUpperCase();

  return withTransaction(async (client) => {
    const eventRes = await client.query<EventLockRow>(
      `SELECT id, organizer_id, status
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId]
    );

    const event = eventRes.rows[0];
    if (!event || event.organizer_id !== organizerId) {
      throw new EventServiceError('FORBIDDEN', 403, 'Acesso negado a este evento.');
    }

    const ticketRes = await client.query<TicketLockRow>(
      `SELECT id, status, checked_in
       FROM tickets
       WHERE event_id = $1 AND UPPER(code) = $2
       FOR UPDATE`,
      [eventId, code]
    );

    const ticket = ticketRes.rows[0];
    if (!ticket) {
      return { ok: false, message: 'Ingresso inválido para este evento' };
    }

    if (event.status === 'cancelled') {
      return { ok: false, message: 'Evento cancelado' };
    }

    if (ticket.status !== 'confirmed') {
      return { ok: false, message: 'Ingresso não confirmado' };
    }

    if (ticket.checked_in === true) {
      return { ok: false, message: 'Ingresso já utilizado' };
    }

    await client.query(
      `UPDATE tickets
       SET checked_in = TRUE, checked_in_at = NOW(), updated_at = NOW()
       WHERE id = $1`,
      [ticket.id]
    );

    return { ok: true, message: 'Entrada liberada' };
  });
}

export async function getEventDashboard(
  eventId: string,
  eventCapacity: number,
  eventStatus: EventStatus
): Promise<EventDashboard> {
  const { rows } = await pool.query<DashboardRow>(
    `SELECT
       COUNT(*) FILTER (WHERE status = 'confirmed')::int AS confirmed_count,
       COUNT(*) FILTER (WHERE status = 'pending')::int AS pending_count,
       COUNT(*) FILTER (WHERE status = 'confirmed' AND checked_in = TRUE)::int AS check_ins_count,
       COUNT(*) FILTER (WHERE status = 'refunded')::int AS refunded_count,
       COALESCE(SUM(unit_price_cents) FILTER (WHERE status = 'confirmed'), 0)::bigint AS revenue_cents
     FROM tickets
     WHERE event_id = $1`,
    [eventId]
  );

  const row = rows[0];
  const confirmedCount = Number(row?.confirmed_count ?? 0);
  const pendingCount = Number(row?.pending_count ?? 0);
  const checkInsCount = Number(row?.check_ins_count ?? 0);
  const refundedCount = Number(row?.refunded_count ?? 0);
  const revenueCents = Number(row?.revenue_cents ?? 0);
  const availableSeats =
    eventStatus === 'cancelled'
      ? 0
      : Math.max(0, eventCapacity - (confirmedCount + pendingCount));

  return {
    confirmedCount,
    pendingCount,
    checkInsCount,
    refundedCount,
    revenueCents,
    availableSeats,
  };
}
