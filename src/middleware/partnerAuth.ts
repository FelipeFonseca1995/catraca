import { Request, Response, NextFunction } from 'express';
import { loadConfig } from '../config';

export function requirePartnerApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): void {
  const expectedKey = loadConfig().partnerApiKey;
  const providedKey = req.header('X-Api-Key');
  if (!providedKey || providedKey !== expectedKey) {
    res.status(401).json({ error: 'unauthorized' });
    return;
  }
  next();
}
