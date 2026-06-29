import { Router } from 'express';
import { z } from 'zod';
import type { MeResponse } from '@hay/shared';
import { config } from '../config.js';
import { clearSession, currentUser, issueSession, verifyCredentials } from '../auth/index.js';
import { subscriptionCount } from '../services/push.js';

const loginSchema = z.object({ username: z.string().min(1), password: z.string().min(1) });

export const authRouter = Router();

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'username and password required' });
    return;
  }
  if (!verifyCredentials(parsed.data.username, parsed.data.password)) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }
  issueSession(res);
  res.json({ authenticated: true, username: parsed.data.username });
});

authRouter.post('/logout', (_req, res) => {
  clearSession(res);
  res.json({ authenticated: false });
});

authRouter.get('/me', (req, res) => {
  const user = currentUser(req);
  const body: MeResponse = {
    authenticated: Boolean(user),
    username: user ?? undefined,
    vapidPublicKey: config.vapid.publicKey,
    pushSubscribed: user ? subscriptionCount() > 0 : false,
  };
  res.json(body);
});
