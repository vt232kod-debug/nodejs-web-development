import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app';
import { UserModel } from '../src/models/user.model';
import { findCookie, registerAndLogin } from './helpers';
import { startTestDB, stopTestDB, clearTestDB } from './setup';

const credentials = { email: 'player@example.com', password: 'correct-horse-battery' };
const secret = process.env.JWT_SECRET!;

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

describe('POST /auth/register', () => {
  it('реєструє користувача та повертає 201 без хешу пароля', async () => {
    const res = await request(app).post('/auth/register').send(credentials);

    expect(res.status).toBe(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      email: credentials.email,
      createdAt: expect.any(String),
    });
    expect(JSON.stringify(res.body)).not.toContain('password');
  });

  it('зберігає в БД хеш, а не сирий пароль', async () => {
    await request(app).post('/auth/register').send(credentials);

    const raw = await mongoose.connection.collection('users').findOne({ email: credentials.email });

    expect(raw?.password).toMatch(/^\$2[aby]\$/);
    expect(raw?.password).not.toBe(credentials.password);
  });

  it('нормалізує email (регістр, пробіли)', async () => {
    const res = await request(app)
      .post('/auth/register')
      .send({ ...credentials, email: '  Player@Example.COM ' });

    expect(res.body.email).toBe('player@example.com');
  });

  it('повертає 409 при повторній реєстрації тієї ж пошти', async () => {
    await request(app).post('/auth/register').send(credentials);

    const res = await request(app)
      .post('/auth/register')
      .send({ ...credentials, email: 'PLAYER@example.com' });

    expect(res.status).toBe(409);
    expect(res.body).toEqual({
      error: 'User with this email is already registered',
    });
  });

  it.each([
    ['некоректний email', { email: 'not-an-email' }],
    ['пароль коротший за 8 символів', { password: 'short' }],
    ['пароль довший за 72 символи', { password: 'x'.repeat(73) }],
    ['без пароля', { password: undefined }],
  ])('повертає 400: %s', async (_case, override) => {
    const res = await request(app)
      .post('/auth/register')
      .send({ ...credentials, ...override });

    expect(res.status).toBe(400);
    expect(res.body.error).toBe('Validation failed');
  });
});

describe('POST /auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/auth/register').send(credentials);
  });

  it('видає access і refresh токени в httpOnly/secure/strict cookies', async () => {
    const res = await request(app).post('/auth/login').send(credentials);

    expect(res.status).toBe(200);
    const access = findCookie(res, 'access_token');
    const refresh = findCookie(res, 'refresh_token');
    for (const cookie of [access, refresh]) {
      expect(cookie).toBeDefined();
      expect(cookie).toMatch(/HttpOnly/);
      expect(cookie).toMatch(/Secure/);
      expect(cookie).toMatch(/SameSite=Strict/);
    }
    expect(access).toMatch(/Max-Age=900;/);
    expect(access).toMatch(/Path=\/;/);
    expect(refresh).toMatch(/Max-Age=2592000;/);
    expect(refresh).toMatch(/Path=\/auth;/);
  });

  it('не повертає токени та пароль у тілі відповіді', async () => {
    const res = await request(app).post('/auth/login').send(credentials);

    expect(Object.keys(res.body).sort()).toEqual(['createdAt', 'email', 'id']);
  });

  it('access-токен містить userId (sub) та строк дії 15 хв', async () => {
    const res = await request(app).post('/auth/login').send(credentials);
    const token = findCookie(res, 'access_token')!.split(';')[0]!.split('=')[1]!;

    const payload = jwt.verify(token, secret) as jwt.JwtPayload;

    expect(payload.sub).toBe(res.body.id);
    expect(payload.type).toBe('access');
    expect(payload.exp! - payload.iat!).toBe(15 * 60);
  });

  it('приймає email у будь-якому регістрі', async () => {
    const res = await request(app)
      .post('/auth/login')
      .send({ ...credentials, email: 'PLAYER@EXAMPLE.COM' });

    expect(res.status).toBe(200);
  });

  it('повертає 401 з однаковим повідомленням для невірного пароля та неіснуючої пошти', async () => {
    const wrongPassword = await request(app)
      .post('/auth/login')
      .send({ ...credentials, password: 'wrong-password' });
    const unknownEmail = await request(app)
      .post('/auth/login')
      .send({ ...credentials, email: 'nobody@example.com' });

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.body).toEqual(unknownEmail.body);
    expect(wrongPassword.body.error).toBe('Invalid email or password');
    expect(findCookie(wrongPassword, 'access_token')).toBeUndefined();
  });

  it('повертає 400 для невалідного тіла', async () => {
    const res = await request(app).post('/auth/login').send({ email: 'x' });

    expect(res.status).toBe(400);
  });
});

describe('POST /auth/refresh', () => {
  it('видає нову пару токенів за валідним refresh-токеном', async () => {
    const user = await registerAndLogin();

    const res = await request(app).post('/auth/refresh').set('Cookie', user.cookies);

    expect(res.status).toBe(204);
    expect(findCookie(res, 'access_token')).toMatch(/HttpOnly/);
    expect(findCookie(res, 'refresh_token')).toMatch(/HttpOnly/);

    // новий access-токен справді працює
    const me = await request(app)
      .get('/auth/me')
      .set('Cookie', findCookie(res, 'access_token')!);
    expect(me.status).toBe(200);
  });

  it('повертає 401 без refresh-cookie', async () => {
    const res = await request(app).post('/auth/refresh');

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('повертає 401 для підробленого токена', async () => {
    const forged = jwt.sign({ type: 'refresh' }, 'another-secret', { subject: 'x' });

    const res = await request(app).post('/auth/refresh').set('Cookie', `refresh_token=${forged}`);

    expect(res.status).toBe(401);
  });

  it('повертає 401 для простроченого refresh-токена', async () => {
    const user = await registerAndLogin();
    const expired = jwt.sign({ type: 'refresh' }, secret, { subject: user.id, expiresIn: -10 });

    const res = await request(app).post('/auth/refresh').set('Cookie', `refresh_token=${expired}`);

    expect(res.status).toBe(401);
  });

  it('не приймає access-токен замість refresh-токена', async () => {
    const user = await registerAndLogin();
    const access = jwt.sign({ type: 'access' }, secret, { subject: user.id });

    const res = await request(app).post('/auth/refresh').set('Cookie', `refresh_token=${access}`);

    expect(res.status).toBe(401);
  });

  it('не приймає токен з рядковим payload', async () => {
    const token = jwt.sign('just-a-string', secret);

    const res = await request(app).post('/auth/refresh').set('Cookie', `refresh_token=${token}`);

    expect(res.status).toBe(401);
  });

  it('повертає 401, якщо користувача вже видалено', async () => {
    const user = await registerAndLogin();
    await UserModel.deleteMany({});

    const res = await request(app).post('/auth/refresh').set('Cookie', user.cookies);

    expect(res.status).toBe(401);
  });
});

describe('POST /auth/logout', () => {
  it('очищує обидві cookies', async () => {
    const user = await registerAndLogin();

    const res = await request(app).post('/auth/logout').set('Cookie', user.cookies);

    expect(res.status).toBe(204);
    const expired = /Expires=Thu, 01 Jan 1970/;
    expect(findCookie(res, 'access_token')).toMatch(expired);
    expect(findCookie(res, 'refresh_token')).toMatch(expired);
    expect(findCookie(res, 'refresh_token')).toMatch(/Path=\/auth/);
  });
});

describe('GET /auth/me', () => {
  it('повертає поточного користувача', async () => {
    const user = await registerAndLogin();

    const res = await request(app).get('/auth/me').set('Cookie', user.cookies);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: user.id, email: user.email });
  });

  it('повертає 401 без токена', async () => {
    const res = await request(app).get('/auth/me');

    expect(res.status).toBe(401);
  });

  it('повертає 401, якщо користувача вже видалено', async () => {
    const user = await registerAndLogin();
    await UserModel.deleteMany({});

    const res = await request(app).get('/auth/me').set('Cookie', user.cookies);

    expect(res.status).toBe(401);
  });
});

describe('JWT_SECRET', () => {
  it('без секрету підпис токена неможливий (500, а не непідписаний токен)', async () => {
    await request(app).post('/auth/register').send(credentials);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    const saved = process.env.JWT_SECRET;
    delete process.env.JWT_SECRET;

    const res = await request(app).post('/auth/login').send(credentials);

    process.env.JWT_SECRET = saved;
    errorSpy.mockRestore();
    expect(res.status).toBe(500);
    expect(findCookie(res, 'access_token')).toBeUndefined();
  });
});
