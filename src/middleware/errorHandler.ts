import { Request, Response, NextFunction } from 'express';
import mongoose from 'mongoose';
import { ZodError } from 'zod';
import { AppError } from './errors';

/** Порушення унікального індексу MongoDB (E11000 duplicate key). */
function isDuplicateKeyError(
  err: Error
): err is Error & { code: number; keyValue: Record<string, unknown> } {
  return err.name === 'MongoServerError' && (err as { code?: number }).code === 11000;
}

/**
 * Єдине місце обробки помилок (middleware з 4 параметрами, реєструється останнім).
 * Розрізняє помилки валідації Zod (400), специфічні помилки Mongoose
 * (CastError → 400, ValidationError → 400, duplicate key → 409),
 * помилки застосунку з власним статусом, невалідний JSON у тілі (400)
 * та решту (500).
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

  // Невалідний формат ObjectId, наприклад GET /api/games/abc
  if (err instanceof mongoose.Error.CastError) {
    res.status(400).json({
      error: `Invalid value for field ${err.path}`,
      value: String(err.value),
    });
    return;
  }

  // Документ не пройшов валідацію Mongoose-схеми
  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({
      error: 'Document validation failed',
      issues: Object.values(err.errors).map((issue) => ({
        path: issue.path,
        message: issue.message,
      })),
    });
    return;
  }

  if (isDuplicateKeyError(err)) {
    res.status(409).json({
      error: 'Game with the same unique field already exists',
      fields: err.keyValue,
    });
    return;
  }

  if (err instanceof AppError) {
    res.status(err.status).json({ error: err.message });
    return;
  }

  // express.json() не зміг розібрати тіло запиту: це помилка клієнта, а не сервера
  if (err instanceof SyntaxError && 'type' in err && err.type === 'entity.parse.failed') {
    res.status(400).json({ error: 'Invalid JSON body' });
    return;
  }

  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
}
