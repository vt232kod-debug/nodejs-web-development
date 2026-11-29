import { Request, Response, NextFunction } from 'express';
import { ZodType } from 'zod';

/**
 * Middleware валідації: парсить тіло запиту через Zod-схему.
 * При невалідних даних ZodError передається в errorHandler через next(err).
 */
export function validate(schema: ZodType) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      req.body = schema.parse(req.body);
      next();
    } catch (err) {
      next(err);
    }
  };
}
