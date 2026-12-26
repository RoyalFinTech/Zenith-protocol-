import { Router } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { env } from '../config.js';
import { HttpError } from '../utils/http.js';
import { handleTelegramUpdate } from '../services/telegram.js';

const router = Router();

router.post('/webhook', async (req,res,next) => {
  if (!env.telegramEnabled) return res.status(404).json({ error: 'Telegram companion is not configured' });
  const supplied = String(req.header('x-telegram-bot-api-secret-token') ?? '');
  const expected = env.telegramWebhookSecret;
  const suppliedBuffer = Buffer.from(supplied);
  const expectedBuffer = Buffer.from(expected);
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    return res.status(401).json({ error: 'Invalid webhook signature' });
  }
  try {
    await handleTelegramUpdate(req.body);
    res.status(200).json({ ok: true });
  } catch (error) {
    next(error instanceof Error ? error : new HttpError(500, 'Telegram update could not be processed'));
  }
});

export default router;
