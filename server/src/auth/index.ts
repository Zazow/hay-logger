import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const COOKIE_NAME = 'hay_session';
const MAX_AGE_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function verifyCredentials(username: string, password: string): boolean {
  // Constant-ish comparison; single-user app behind VPN + TLS.
  return username === config.auth.username && password === config.auth.password;
}

export function issueSession(res: Response): void {
  const token = jwt.sign({ sub: config.auth.username }, config.auth.sessionSecret, {
    expiresIn: '90d',
  });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.cookieSecure,
    sameSite: 'lax',
    maxAge: MAX_AGE_MS,
    path: '/',
  });
}

export function clearSession(res: Response): void {
  res.clearCookie(COOKIE_NAME, { path: '/' });
}

export function currentUser(req: Request): string | null {
  const token = req.cookies?.[COOKIE_NAME];
  if (!token) return null;
  try {
    const payload = jwt.verify(token, config.auth.sessionSecret) as { sub?: string };
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (currentUser(req)) {
    // Sliding renewal so an active user is never logged out mid-use.
    issueSession(res);
    next();
    return;
  }
  res.status(401).json({ error: 'Unauthorized' });
}
