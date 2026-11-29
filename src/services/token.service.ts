import type { CookieOptions, Response } from 'express';
import jwt from 'jsonwebtoken';
import { UnauthorizedError } from '../middleware/errors';

export const ACCESS_COOKIE = 'access_token';
export const REFRESH_COOKIE = 'refresh_token';

const ACCESS_TTL_SECONDS = 15 * 60; // 15 хвилин
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60; // 30 днів

type TokenType = 'access' | 'refresh';

function getSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) throw new Error('JWT_SECRET is not defined');
  return secret;
}

function sign(userId: string, type: TokenType, ttlSeconds: number): string {
  // type у payload не дає використати refresh-токен як access і навпаки
  return jwt.sign({ type }, getSecret(), { subject: userId, expiresIn: ttlSeconds });
}

/** Перевіряє підпис, строк дії й тип токена. Повертає userId (sub). */
export function verifyToken(token: string, type: TokenType): string {
  let payload: string | jwt.JwtPayload;
  try {
    payload = jwt.verify(token, getSecret());
  } catch {
    throw new UnauthorizedError();
  }
  if (typeof payload === 'string' || payload.type !== type || !payload.sub) {
    throw new UnauthorizedError();
  }
  return payload.sub;
}

const baseCookie: CookieOptions = {
  httpOnly: true, // недоступні з JavaScript → захист від крадіжки через XSS
  secure: true, // лише HTTPS (localhost браузери вважають безпечним)
  sameSite: 'strict', // не надсилаються з чужих сайтів → захист від CSRF
};

const accessCookie: CookieOptions = { ...baseCookie, path: '/' };
// Refresh-токен потрібен лише ендпоінтам /auth — не відправляємо його з кожним запитом
const refreshCookie: CookieOptions = { ...baseCookie, path: '/auth' };

/** Видає нову пару токенів і записує їх у httpOnly cookies. */
export function issueAuthCookies(res: Response, userId: string): void {
  res.cookie(ACCESS_COOKIE, sign(userId, 'access', ACCESS_TTL_SECONDS), {
    ...accessCookie,
    maxAge: ACCESS_TTL_SECONDS * 1000,
  });
  res.cookie(REFRESH_COOKIE, sign(userId, 'refresh', REFRESH_TTL_SECONDS), {
    ...refreshCookie,
    maxAge: REFRESH_TTL_SECONDS * 1000,
  });
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(ACCESS_COOKIE, accessCookie);
  res.clearCookie(REFRESH_COOKIE, refreshCookie);
}
