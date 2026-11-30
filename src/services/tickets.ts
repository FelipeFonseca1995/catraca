import crypto from 'node:crypto';
import { pool, withTransaction } from '../db/pool';
import { generateId } from '../lib/security';
import { scheduleGatewayDecision } from './gateway';

export type TicketChannel = 'vitrine' | 'partner';
export type TicketStatus =
  | 'pending'
  | 'confirmed'
  | 'declined'
  | 'cancelled'
  | 'refunded';

export type TicketErrorCode =
  | 'INVALID_CARD'
  | 'EVENT_NOT_AVAILABLE'
  | 'SOLD_OUT';

export class TicketError extends Error {
  readonly code: TicketErrorCode;

  constructor(code: TicketErrorCode, message?: string) {
    super(message ?? code);
    this.name = 'TicketError';
    this.code = code;
  }
}

export interface ReserveTicketInput {
  eventId: string;
  userId?: string | null;
  buyerEmail: string;
  channel: TicketChannel;
  cardNumber: string;
}

export interface TicketRecord {
  id: string;
  code: string;
  eventId: string;
  userId: string | null;
  buyerEmail: string;
  channel: TicketChannel;
  status: TicketStatus;
  unitPriceCents: number;
  checkedIn: boolean;
  checkedInAt: Date | null;
  cardLast4: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface UserTicketRecord extends TicketRecord {
  eventName: string;
  eventStartsAt: Date;
  eventLocation: string;
  eventStatus: string;
}

export interface EventAvailability {
  capacity: number;
  occupiedSeats: number;
  availableSeats: number;
}

interface DbTicketRow {
  id: string;
  code: string;
  event_id: string;
  user_id: string | null;
  buyer_email: string;
  channel: TicketChannel;
  status: TicketStatus;
  unit_price_cents: number;
  checked_in: boolean;
  checked_in_at: Date | null;
  card_last4: string;
  created_at: Date;
  updated_at: Date;
}

interface DbUserTicketRow extends DbTicketRow {
  event_name: string;
  event_starts_at: Date;
  event_location: string;
  event_status: string;
}

const CARD_NUMBER_REGEX = /^\d{16}$/;
const TICKET_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const TICKET_CODE_LENGTH = 8;
const MAX_CODE_GENERATION_ATTEMPTS = 10;

export function validateCardNumber(cardNumber: string): boolean {
  return typeof cardNumber === 'string' && CARD_NUMBER_REGEX.test(cardNumber);
}

export function generateTicketCode(): string {
  let code = '';
  for (let i = 0; i < TICKET_CODE_LENGTH; i++) {
    const idx = crypto.randomInt(0, TICKET_CODE_ALPHABET.length);
    code += TICKET_CODE_ALPHABET[idx];
  }
  return code;
}

function mapTicketRow(row: DbTicketRow): TicketRecord {
  return {
    id: row.id,
    code: row.code,
    eventId: row.event_id,
    userId: row.user_id,
    buyerEmail: row.buyer_email,
    channel: row.channel,
    status: row.status,
    unitPriceCents: row.unit_price_cents,
    checkedIn: row.checked_in,
    checkedInAt: row.checked_in_at,
    cardLast4: row.card_last4,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function reserveTicket(
  input: ReserveTicketInput
): Promise<TicketRecord> {
  if (!validateCardNumber(input.cardNumber)) {
    throw new TicketError(
      'INVALID_CARD',
      'Número do cartão deve conter exatamente 16 dígitos.'
    );
  }

  const cardLast4 = input.cardNumber.slice(-4);
  const normalizedEmail = input.buyerEmail.trim().toLowerCase();

  const ticket = await withTransaction(async (client) => {
    const eventRes = await client.query<{
      id: string;
      status: string;
      capacity: number;
      price_cents: number;
    }>(
      `SELECT id, status, capacity, price_cents
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [input.eventId]
    );

    if (eventRes.rows.length === 0 || eventRes.rows[0].status !== 'published') {
      throw new TicketError(
        'EVENT_NOT_AVAILABLE',
        'Evento não disponível para reserva.'
      );
    }

    const event = eventRes.rows[0];

    const occupiedRes = await client.query<{ occupied: number }>(
      `SELECT COUNT(*)::int AS occupied
       FROM tickets
       WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
      [event.id]
    );

    const occupied = occupiedRes.rows[0]?.occupied ?? 0;
    if (occupied >= event.capacity) {
      throw new TicketError('SOLD_OUT', 'Ingressos esgotados.');
    }

    for (let attempt = 0; attempt < MAX_CODE_GENERATION_ATTEMPTS; attempt++) {
      const ticketId = generateId('tkt');
      const code = generateTicketCode();
      await client.query('SAVEPOINT sp_insert_ticket');
      try {
        const insertRes = await client.query<DbTicketRow>(
          `INSERT INTO tickets (
             id, code, event_id, user_id, buyer_email, channel, status,
             unit_price_cents, card_last4
           )
           VALUES ($1, $2, $3, $4, $5, $6, 'pending', $7, $8)
           RETURNING *`,
          [
            ticketId,
            code,
            event.id,
            input.userId ?? null,
            normalizedEmail,
            input.channel,
            event.price_cents,
            cardLast4,
          ]
        );
        await client.query('RELEASE SAVEPOINT sp_insert_ticket');
        return mapTicketRow(insertRes.rows[0]);
      } catch (err: unknown) {
        await client.query('ROLLBACK TO SAVEPOINT sp_insert_ticket');
        const pgErr = err as { code?: string };
        if (pgErr.code === '23505' && attempt < MAX_CODE_GENERATION_ATTEMPTS - 1) {
          continue;
        }
        throw err;
      }
    }

    throw new Error('Falha ao gerar código único de ingresso.');
  });

  scheduleGatewayDecision(ticket.id, input.cardNumber);
  return ticket;
}

export async function getEventAvailability(
  eventId: string
): Promise<EventAvailability> {
  const { rows } = await pool.query<{
    capacity: number;
    status: string;
    occupied_seats: number;
  }>(
    `SELECT
       e.capacity,
       e.status,
       (
         SELECT COUNT(*)::int
         FROM tickets t
         WHERE t.event_id = e.id AND t.status IN ('pending', 'confirmed')
       ) AS occupied_seats
     FROM events e
     WHERE e.id = $1`,
    [eventId]
  );

  if (rows.length === 0) {
    throw new TicketError('EVENT_NOT_AVAILABLE', 'Evento não encontrado.');
  }

  const row = rows[0];
  const availableSeats =
    row.status === 'cancelled'
      ? 0
      : Math.max(0, row.capacity - row.occupied_seats);

  return {
    capacity: row.capacity,
    occupiedSeats: row.occupied_seats,
    availableSeats,
  };
}

export async function getTicketById(
  ticketId: string
): Promise<TicketRecord | null> {
  const { rows } = await pool.query<DbTicketRow>(
    `SELECT * FROM tickets WHERE id = $1`,
    [ticketId]
  );
  if (rows.length === 0) {
    return null;
  }
  return mapTicketRow(rows[0]);
}

export async function listTicketsByUser(
  userId: string
): Promise<UserTicketRecord[]> {
  const { rows } = await pool.query<DbUserTicketRow>(
    `SELECT
       t.*,
       e.name AS event_name,
       e.starts_at AS event_starts_at,
       e.location AS event_location,
       e.status AS event_status
     FROM tickets t
     JOIN events e ON e.id = t.event_id
     WHERE t.user_id = $1
     ORDER BY t.created_at DESC`,
    [userId]
  );

  return rows.map((row) => ({
    ...mapTicketRow(row),
    eventName: row.event_name,
    eventStartsAt: row.event_starts_at,
    eventLocation: row.event_location,
    eventStatus: row.event_status,
  }));
}
