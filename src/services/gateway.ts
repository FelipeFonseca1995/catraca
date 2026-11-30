import { loadConfig } from '../config';
import { withTransaction } from '../db/pool';

export type GatewayDecisionStatus = 'confirmed' | 'declined';

export interface GatewayBehavior {
  status: GatewayDecisionStatus;
  delayMs: number;
  minDelayMs: number;
  maxDelayMs: number;
  baseMinDelayMs: number;
  baseMaxDelayMs: number;
}

interface PendingGatewayTask {
  timer: NodeJS.Timeout;
  promise: Promise<void>;
  cancel: () => void;
}

const pendingTasks = new Set<PendingGatewayTask>();

export function resolveGatewayBehavior(cardNumber: string): GatewayBehavior {
  const last4 = cardNumber.slice(-4);
  const { gatewayDelayScale } = loadConfig();

  let status: GatewayDecisionStatus;
  let baseMinDelayMs: number;
  let baseMaxDelayMs: number;

  switch (last4) {
    case '0001':
      status = 'confirmed';
      baseMinDelayMs = 2000;
      baseMaxDelayMs = 5000;
      break;
    case '0002':
      status = 'declined';
      baseMinDelayMs = 2000;
      baseMaxDelayMs = 5000;
      break;
    case '0003':
      status = 'confirmed';
      baseMinDelayMs = 30000;
      baseMaxDelayMs = 40000;
      break;
    case '0004':
      status = 'declined';
      baseMinDelayMs = 30000;
      baseMaxDelayMs = 40000;
      break;
    default:
      status = 'declined';
      baseMinDelayMs = 2000;
      baseMaxDelayMs = 5000;
      break;
  }

  const baseDelay =
    baseMinDelayMs + Math.random() * (baseMaxDelayMs - baseMinDelayMs);
  const delayMs = Math.max(1, Math.round(baseDelay * gatewayDelayScale));
  const minDelayMs = Math.max(1, Math.round(baseMinDelayMs * gatewayDelayScale));
  const maxDelayMs = Math.max(1, Math.round(baseMaxDelayMs * gatewayDelayScale));

  return {
    status,
    delayMs,
    minDelayMs,
    maxDelayMs,
    baseMinDelayMs,
    baseMaxDelayMs,
  };
}

export async function applyGatewayResult(
  ticketId: string,
  nextStatus: GatewayDecisionStatus
): Promise<boolean> {
  return withTransaction(async (client) => {
    const { rows } = await client.query<{
      ticket_status: string;
      event_status: string;
    }>(
      `SELECT t.status AS ticket_status, e.status AS event_status
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       WHERE t.id = $1
       FOR UPDATE OF t, e`,
      [ticketId]
    );

    if (rows.length === 0) {
      return false;
    }

    const row = rows[0];
    if (row.ticket_status === 'pending' && row.event_status !== 'cancelled') {
      await client.query(
        `UPDATE tickets
         SET status = $1, updated_at = NOW()
         WHERE id = $2`,
        [nextStatus, ticketId]
      );
      return true;
    }

    return false;
  });
}

export function scheduleGatewayDecision(
  ticketId: string,
  cardNumber: string
): GatewayBehavior {
  const behavior = resolveGatewayBehavior(cardNumber);

  let resolveTask!: () => void;
  const promise = new Promise<void>((resolve) => {
    resolveTask = resolve;
  });

  const task: PendingGatewayTask = {
    timer: undefined as unknown as NodeJS.Timeout,
    promise,
    cancel: () => {
      clearTimeout(task.timer);
      if (pendingTasks.delete(task)) {
        resolveTask();
      }
    },
  };

  task.timer = setTimeout(async () => {
    try {
      await applyGatewayResult(ticketId, behavior.status);
    } catch (err) {
      console.error(`Gateway error for ticket ${ticketId}:`, err);
    } finally {
      if (pendingTasks.delete(task)) {
        resolveTask();
      }
    }
  }, behavior.delayMs);

  task.timer.unref();
  pendingTasks.add(task);

  return behavior;
}

export async function waitForPendingGatewayDecisions(): Promise<void> {
  while (pendingTasks.size > 0) {
    const snapshot = Array.from(pendingTasks, (t) => t.promise);
    await Promise.all(snapshot);
  }
}

export function clearPendingGatewayDecisions(): void {
  for (const task of Array.from(pendingTasks)) {
    task.cancel();
  }
}
