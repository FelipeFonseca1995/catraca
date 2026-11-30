import { Request, Response, NextFunction } from 'express';
import { pool } from '../db/pool';
import { generateId } from '../lib/security';

export interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'participant' | 'organizer';
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export const SESSION_COOKIE_NAME = 'catraca_sid';

export async function createSession(userId: string): Promise<string> {
  const sid = generateId('ses');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  await pool.query(
    `INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)`,
    [sid, userId, expiresAt]
  );
  return sid;
}

export async function deleteSession(sid: string): Promise<void> {
  await pool.query(`DELETE FROM sessions WHERE id = $1`, [sid]);
}

export async function attachCurrentUser(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const sid = req.cookies?.[SESSION_COOKIE_NAME];
    if (typeof sid === 'string' && sid.length > 0) {
      const result = await pool.query<AuthUser>(
        `SELECT u.id, u.name, u.email, u.role
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = $1 AND s.expires_at > NOW()`,
        [sid]
      );
      if (result.rows[0]) {
        req.user = result.rows[0];
      }
    }
    next();
  } catch (err) {
    next(err);
  }
}

export function requireParticipant(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.redirect(303, '/login');
    return;
  }
  if (req.user.role !== 'participant') {
    res.status(403).send('Acesso restrito a participantes.');
    return;
  }
  next();
}

export function requireOrganizer(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  if (!req.user) {
    res.redirect(303, '/login');
    return;
  }
  if (req.user.role !== 'organizer') {
    res.status(403).send('Acesso restrito a organizadores.');
    return;
  }
  next();
}
