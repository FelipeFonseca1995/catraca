import { PoolClient } from 'pg';
import { pool, withTransaction } from '../db/pool';
import { generateId } from '../lib/security';

export type EventStatus = 'draft' | 'published' | 'cancelled';

export interface EventRecord {
  id: string;
  organizerId: string;
  name: string;
  startsAt: Date;
  location: string;
  capacity: number;
  priceCents: number;
  status: EventStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface EventInput {
  name: string;
  startsAt: string | Date;
  location: string;
  capacity: number | string;
  priceCents?: number;
  price?: string;
}

export type EventErrorCode =
  | 'VALIDATION_ERROR'
  | 'FORBIDDEN'
  | 'EVENT_CANCELLED'
  | 'CAPACITY_BELOW_OCCUPIED';

export class EventServiceError extends Error {
  constructor(
    public readonly code: EventErrorCode,
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'EventServiceError';
  }
}

interface EventRow {
  id: string;
  organizer_id: string;
  name: string;
  starts_at: Date | string;
  location: string;
  capacity: number;
  price_cents: number;
  status: EventStatus;
  created_at: Date | string;
  updated_at: Date | string;
}

const EVENT_COLUMNS = `id, organizer_id, name, starts_at, location, capacity, price_cents, status, created_at, updated_at`;

function mapEventRow(row: EventRow): EventRecord {
  return {
    id: row.id,
    organizerId: row.organizer_id,
    name: row.name,
    startsAt: row.starts_at instanceof Date ? row.starts_at : new Date(row.starts_at),
    location: row.location,
    capacity: Number(row.capacity),
    priceCents: Number(row.price_cents),
    status: row.status,
    createdAt: row.created_at instanceof Date ? row.created_at : new Date(row.created_at),
    updatedAt: row.updated_at instanceof Date ? row.updated_at : new Date(row.updated_at),
  };
}

export function parsePriceToCents(raw: string): number | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let normalized: string;
  if (trimmed.includes(',')) {
    const validBrWithDots = /^\d{1,3}(?:\.\d{3})+(?:,\d{1,2})?$/;
    const validBrPlain = /^\d+(?:,\d{1,2})?$/;
    if (!validBrWithDots.test(trimmed) && !validBrPlain.test(trimmed)) {
      return null;
    }
    normalized = trimmed.replace(/\./g, '').replace(',', '.');
  } else {
    if (!/^\d+(?:\.\d{1,2})?$/.test(trimmed)) {
      return null;
    }
    normalized = trimmed;
  }

  const [wholePart, fracPart = ''] = normalized.split('.');
  const reais = Number(wholePart);
  const centavos = Number(fracPart.padEnd(2, '0'));
  const totalCents = reais * 100 + centavos;
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0) {
    return null;
  }
  return totalCents;
}

function isValidCalendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

export function parseStartsAt(raw: string): Date | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const localMatch = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/.exec(trimmed);
  const isoTzMatch =
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?(Z|[+-]\d{2}:\d{2})$/.exec(
      trimmed
    );

  const match = localMatch ?? isoTzMatch;
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = match[6] ? Number(match[6]) : 0;

  if (!isValidCalendarDate(year, month, day) || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  if (isoTzMatch) {
    const tz = isoTzMatch[8];
    if (tz !== 'Z') {
      const tzHour = Number(tz.slice(1, 3));
      const tzMin = Number(tz.slice(4, 6));
      if (tzHour > 23 || tzMin > 59) return null;
    }
  }

  const isoString = localMatch
    ? `${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6] ?? '00'}-03:00`
    : trimmed;

  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
    return null;
  }

  return parsed;
}

export function formatStartsAtForInput(date: Date | string): string {
  const d = date instanceof Date ? date : new Date(date);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(d);

  const lookup = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${lookup.year}-${lookup.month}-${lookup.day}T${lookup.hour}:${lookup.minute}`;
}

export function formatPriceForInput(priceCents: number): string {
  return (priceCents / 100).toFixed(2).replace('.', ',');
}

interface ValidatedEventInput {
  name: string;
  startsAt: Date;
  location: string;
  capacity: number;
  priceCents: number;
}

function validateEventInput(input: EventInput): ValidatedEventInput {
  const name = typeof input.name === 'string' ? input.name.trim() : '';
  if (!name) {
    throw new EventServiceError('VALIDATION_ERROR', 400, 'Informe o nome do evento.');
  }

  let startsAt: Date | null = null;
  if (input.startsAt instanceof Date) {
    if (!Number.isNaN(input.startsAt.getTime()) && input.startsAt.getTime() > Date.now()) {
      startsAt = input.startsAt;
    }
  } else if (typeof input.startsAt === 'string') {
    startsAt = parseStartsAt(input.startsAt);
  }
  if (!startsAt) {
    throw new EventServiceError(
      'VALIDATION_ERROR',
      400,
      'Data e hora do evento devem ser válidas e estritamente no futuro.'
    );
  }

  const location = typeof input.location === 'string' ? input.location.trim() : '';
  if (!location) {
    throw new EventServiceError('VALIDATION_ERROR', 400, 'Informe o local do evento.');
  }

  let capacity: number;
  if (typeof input.capacity === 'number') {
    capacity = input.capacity;
  } else if (typeof input.capacity === 'string' && /^\d+$/.test(input.capacity.trim())) {
    capacity = Number(input.capacity.trim());
  } else {
    capacity = NaN;
  }
  if (!Number.isInteger(capacity) || capacity < 1) {
    throw new EventServiceError(
      'VALIDATION_ERROR',
      400,
      'A lotação deve ser um número inteiro maior ou igual a 1.'
    );
  }

  let priceCents: number | null = null;
  if (typeof input.priceCents === 'number') {
    priceCents =
      Number.isInteger(input.priceCents) && input.priceCents > 0 ? input.priceCents : null;
  } else if (typeof input.price === 'string') {
    priceCents = parsePriceToCents(input.price);
  }
  if (!priceCents) {
    throw new EventServiceError(
      'VALIDATION_ERROR',
      400,
      'Informe um preço válido maior que zero (ex.: 100,00).'
    );
  }

  return { name, startsAt, location, capacity, priceCents };
}

async function countOccupiedSeats(client: PoolClient, eventId: string): Promise<number> {
  const result = await client.query<{ occupied: number }>(
    `SELECT COUNT(*)::int AS occupied
     FROM tickets
     WHERE event_id = $1 AND status IN ('pending', 'confirmed')`,
    [eventId]
  );
  return result.rows[0]?.occupied ?? 0;
}

export async function createEvent(
  organizerId: string,
  input: EventInput
): Promise<EventRecord> {
  const validated = validateEventInput(input);
  const id = generateId('evt');

  const result = await pool.query<EventRow>(
    `INSERT INTO events (id, organizer_id, name, starts_at, location, capacity, price_cents, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, 'draft')
     RETURNING ${EVENT_COLUMNS}`,
    [
      id,
      organizerId,
      validated.name,
      validated.startsAt,
      validated.location,
      validated.capacity,
      validated.priceCents,
    ]
  );

  return mapEventRow(result.rows[0]);
}

export async function updateEvent(
  organizerId: string,
  eventId: string,
  input: EventInput
): Promise<EventRecord> {
  return withTransaction(async (client) => {
    const existingResult = await client.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const existing = existingResult.rows[0];
    if (!existing || existing.organizer_id !== organizerId) {
      throw new EventServiceError('FORBIDDEN', 403, 'Acesso negado a este evento.');
    }

    if (existing.status === 'cancelled') {
      throw new EventServiceError(
        'EVENT_CANCELLED',
        409,
        'Eventos cancelados não podem ser editados.'
      );
    }

    const validated = validateEventInput(input);
    const occupiedSeats = await countOccupiedSeats(client, eventId);
    if (validated.capacity < occupiedSeats) {
      throw new EventServiceError(
        'CAPACITY_BELOW_OCCUPIED',
        409,
        `Não é possível reduzir a lotação para ${validated.capacity}: já existem ${occupiedSeats} vaga(s) ocupada(s).`
      );
    }

    const updated = await client.query<EventRow>(
      `UPDATE events
       SET name = $1,
           starts_at = $2,
           location = $3,
           capacity = $4,
           price_cents = $5,
           updated_at = NOW()
       WHERE id = $6
       RETURNING ${EVENT_COLUMNS}`,
      [
        validated.name,
        validated.startsAt,
        validated.location,
        validated.capacity,
        validated.priceCents,
        eventId,
      ]
    );

    return mapEventRow(updated.rows[0]);
  });
}

export async function publishEvent(
  organizerId: string,
  eventId: string
): Promise<EventRecord> {
  return withTransaction(async (client) => {
    const existingResult = await client.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const existing = existingResult.rows[0];
    if (!existing || existing.organizer_id !== organizerId) {
      throw new EventServiceError('FORBIDDEN', 403, 'Acesso negado a este evento.');
    }

    if (existing.status === 'cancelled') {
      throw new EventServiceError(
        'EVENT_CANCELLED',
        409,
        'Eventos cancelados não podem ser publicados.'
      );
    }

    if (existing.status === 'published') {
      return mapEventRow(existing);
    }

    const updated = await client.query<EventRow>(
      `UPDATE events
       SET status = 'published', updated_at = NOW()
       WHERE id = $1
       RETURNING ${EVENT_COLUMNS}`,
      [eventId]
    );

    return mapEventRow(updated.rows[0]);
  });
}

export async function cancelEvent(
  organizerId: string,
  eventId: string
): Promise<EventRecord> {
  return withTransaction(async (client) => {
    const existingResult = await client.query<EventRow>(
      `SELECT ${EVENT_COLUMNS} FROM events WHERE id = $1 FOR UPDATE`,
      [eventId]
    );
    const existing = existingResult.rows[0];
    if (!existing || existing.organizer_id !== organizerId) {
      throw new EventServiceError('FORBIDDEN', 403, 'Acesso negado a este evento.');
    }

    if (existing.status === 'cancelled') {
      throw new EventServiceError(
        'EVENT_CANCELLED',
        409,
        'Este evento já foi cancelado.'
      );
    }

    if (existing.status !== 'published') {
      throw new EventServiceError(
        'VALIDATION_ERROR',
        400,
        'Apenas eventos publicados podem ser cancelados.'
      );
    }

    const updated = await client.query<EventRow>(
      `UPDATE events
       SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1
       RETURNING ${EVENT_COLUMNS}`,
      [eventId]
    );

    await client.query(
      `UPDATE tickets
       SET status = CASE
             WHEN status = 'confirmed' THEN 'refunded'
             WHEN status = 'pending' THEN 'cancelled'
             ELSE status
           END,
           updated_at = NOW()
       WHERE event_id = $1 AND status IN ('confirmed', 'pending')`,
      [eventId]
    );

    return mapEventRow(updated.rows[0]);
  });
}

export async function listOrganizerEvents(organizerId: string): Promise<EventRecord[]> {
  const result = await pool.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE organizer_id = $1
     ORDER BY starts_at ASC, created_at DESC`,
    [organizerId]
  );
  return result.rows.map(mapEventRow);
}

export async function getOrganizerEventById(
  organizerId: string,
  eventId: string
): Promise<EventRecord | null> {
  const result = await pool.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE id = $1 AND organizer_id = $2`,
    [eventId, organizerId]
  );
  return result.rows[0] ? mapEventRow(result.rows[0]) : null;
}

export async function listPublishedEvents(): Promise<EventRecord[]> {
  const result = await pool.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE status = 'published'
     ORDER BY starts_at ASC`,
    []
  );
  return result.rows.map(mapEventRow);
}

export async function getPublishedEventById(eventId: string): Promise<EventRecord | null> {
  const result = await pool.query<EventRow>(
    `SELECT ${EVENT_COLUMNS}
     FROM events
     WHERE id = $1 AND status = 'published'`,
    [eventId]
  );
  return result.rows[0] ? mapEventRow(result.rows[0]) : null;
}
