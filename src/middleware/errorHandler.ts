import { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { AppError } from './errors';

/**
 * Єдине місце обробки помилок (middleware з 4 параметрами, реєструється останнім).
 * Розрізняє помилки валідації (ZodError → 400), помилки застосунку
 * з власним статусом (AppError → status) та решту (→ 500).
 */
export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof ZodError) {
    res.status(400).json({
      error: 'Validation failed',
      issues: err.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  res.status(500).json({ error: 'Internal server error' });
}
