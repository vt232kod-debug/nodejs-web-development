import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { version } from '../../package.json';

const router = Router();

/**
 * GET /health — стан застосунку для healthcheck Docker.
 * 200, якщо з'єднання з MongoDB активне; 503 — якщо ні.
 */
router.get('/', (_req: Request, res: Response) => {
  const state = mongoose.connection.readyState;
  const isConnected = state === mongoose.ConnectionStates.connected;

  res.status(isConnected ? 200 : 503).json({
    status: isConnected ? 'ok' : 'unavailable',
    // ConnectionStates — enum Mongoose: 1 → 'connected', 0 → 'disconnected' тощо
    database: mongoose.ConnectionStates[state],
    version,
    uptime: Math.round(process.uptime()),
  });
});

export default router;
