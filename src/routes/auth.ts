import { Router, Request, Response } from 'express';
import { ConflictError, UnauthorizedError } from '../middleware/errors';
import { requireAuth } from '../middleware/requireAuth';
import { validate } from '../middleware/validate';
import { UserModel } from '../models/user.model';
import { loginSchema, registerSchema, LoginInput, RegisterInput } from '../schemas/auth.schema';
import {
  REFRESH_COOKIE,
  clearAuthCookies,
  issueAuthCookies,
  verifyToken,
} from '../services/token.service';

const router = Router();

/**
 * POST /auth/register — реєстрація.
 * Пароль хешується у pre-save hook моделі User, у відповіді хешу немає.
 */
router.post('/register', validate(registerSchema), async (req: Request, res: Response) => {
  const { email, password } = req.body as RegisterInput;

  if (await UserModel.exists({ email })) {
    throw new ConflictError('User with this email is already registered');
  }
  // Унікальний індекс на email додатково страхує від гонки двох
  // одночасних реєстрацій (E11000 → 409 у errorHandler)
  const user = await UserModel.create({ email, password });

  res.status(201).json(user);
});

/**
 * POST /auth/login — вхід. Токени повертаються лише в httpOnly cookies,
 * тіло відповіді містить тільки дані користувача.
 */
router.post('/login', validate(loginSchema), async (req: Request, res: Response) => {
  const { email, password } = req.body as LoginInput;

  const user = await UserModel.findOne({ email }).select('+password');
  // Однакова відповідь для «немає користувача» і «невірний пароль»
  if (!user || !(await user.comparePassword(password))) {
    throw new UnauthorizedError('Invalid email or password');
  }

  issueAuthCookies(res, user.id);
  res.status(200).json(user);
});

/** POST /auth/refresh — нова пара токенів за refresh-токеном з cookie. */
router.post('/refresh', async (req: Request, res: Response) => {
  const token: unknown = req.cookies?.[REFRESH_COOKIE];
  const userId = verifyToken(typeof token === 'string' ? token : '', 'refresh');

  // Користувача могли видалити після видачі refresh-токена
  if (!(await UserModel.exists({ _id: userId }))) {
    throw new UnauthorizedError();
  }

  issueAuthCookies(res, userId);
  res.status(204).end();
});

/** POST /auth/logout — очищення обох cookies. */
router.post('/logout', (_req: Request, res: Response) => {
  clearAuthCookies(res);
  res.status(204).end();
});

/** GET /auth/me — поточний користувач (перевірка, що сесія активна). */
router.get('/me', requireAuth, async (req: Request, res: Response) => {
  const user = await UserModel.findById(req.userId);
  if (!user) {
    throw new UnauthorizedError();
  }
  res.status(200).json(user);
});

export default router;
