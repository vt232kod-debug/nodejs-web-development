import type { RequestHandler } from 'express';
import { ACCESS_COOKIE, verifyToken } from '../services/token.service';

declare module 'express-serve-static-core' {
  interface Request {
    /** Заповнюється requireAuth після успішної перевірки access-токена. */
    userId?: string;
  }
}

/**
 * Пропускає запит далі лише з валідним access-токеном у cookie.
 * Інакше — 401 без подробиць (errorHandler формує відповідь з UnauthorizedError).
 */
export const requireAuth: RequestHandler = (req, _res, next) => {
  const token: unknown = req.cookies[ACCESS_COOKIE];
  req.userId = verifyToken(typeof token === 'string' ? token : '', 'access');
  next();
};
