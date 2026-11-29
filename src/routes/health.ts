import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { name, version } from '../../package.json';

const router = Router();

/**
 * GET /health — стан застосунку для healthcheck Docker та Clever Cloud
 * (змінна середовища CC_HEALTH_CHECK_PATH=/health).
 * 200, якщо з'єднання з MongoDB активне; 503 — якщо ні.
 */
router.get('/', (_req: Request, res: Response) => {
  const state = mongoose.connection.readyState;
  const isConnected = state === mongoose.ConnectionStates.connected;

  res.status(isConnected ? 200 : 503).json({
    status: isConnected ? 'ok' : 'unavailable',
    name,
    version,
    // На Clever Cloud ідентифікатор інстансу приходить у змінній середовища,
    // локально його немає — тоді показуємо 'local'
    instance: process.env.INSTANCE_ID ?? 'local',
    // ConnectionStates — enum Mongoose: 1 → 'connected', 0 → 'disconnected' тощо
    database: mongoose.ConnectionStates[state],
    uptime: Math.round(process.uptime()),
  });
});

export default router;
