import request from 'supertest';
import app from '../src/app';

export interface TestUser {
  id: string;
  email: string;
  /** Заголовки Set-Cookie з логіну — передаються далі як Cookie. */
  cookies: string[];
}

/** Реєструє користувача, логінить його та повертає cookies з токенами. */
export async function registerAndLogin(
  email = 'player@example.com',
  password = 'super-secret-1',
): Promise<TestUser> {
  const registered = await request(app).post('/auth/register').send({ email, password });
  const login = await request(app).post('/auth/login').send({ email, password });
  return {
    id: registered.body.id,
    email,
    cookies: [login.headers['set-cookie']].flat() as string[],
  };
}

/** Знаходить cookie за імʼям у заголовках Set-Cookie. */
export function findCookie(res: request.Response, name: string): string | undefined {
  const header = [res.headers['set-cookie'] ?? []].flat() as string[];
  return header.find((cookie) => cookie.startsWith(`${name}=`));
}
