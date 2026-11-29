import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app';
import { CreateGameInput } from '../src/schemas/game.schema';
import { registerAndLogin, TestUser } from './helpers';
import { startTestDB, stopTestDB, clearTestDB } from './setup';

const azul: CreateGameInput = {
  title: 'Azul',
  description: 'Гра про викладання мозаїки з плиток',
  minPlayers: 2,
  maxPlayers: 4,
  playTimeMinutes: 40,
  difficulty: 'easy',
};

let alice: TestUser;
let bob: TestUser;
let gameId: string;

beforeAll(startTestDB);
beforeEach(async () => {
  alice = await registerAndLogin('alice@example.com');
  bob = await registerAndLogin('bob@example.com');
  const res = await request(app).post('/api/games').set('Cookie', alice.cookies).send(azul);
  gameId = res.body.id;
});
afterEach(clearTestDB);
afterAll(stopTestDB);

describe('requireAuth', () => {
  it.each([
    ['POST', () => request(app).post('/api/games').send({ ...azul, title: 'Azul 2' })],
    ['PUT', () => request(app).put(`/api/games/${gameId}`).send(azul)],
    ['PATCH', () => request(app).patch(`/api/games/${gameId}`).send({ playTimeMinutes: 30 })],
    ['DELETE', () => request(app).delete(`/api/games/${gameId}`)],
  ])('%s без токена → 401 без подробиць', async (_method, send) => {
    const res = await send();

    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
  });

  it('відхиляє прострочений access-токен', async () => {
    const expired = jwt.sign({ type: 'access' }, process.env.JWT_SECRET!, {
      subject: alice.id,
      expiresIn: -10,
    });

    const res = await request(app)
      .post('/api/games')
      .set('Cookie', `access_token=${expired}`)
      .send({ ...azul, title: 'Azul: Summer Pavilion' });

    expect(res.status).toBe(401);
  });

  it('відхиляє токен з невірним підписом', async () => {
    const forged = jwt.sign({ type: 'access' }, 'attacker-secret', { subject: alice.id });

    const res = await request(app)
      .delete(`/api/games/${gameId}`)
      .set('Cookie', `access_token=${forged}`);

    expect(res.status).toBe(401);
  });

  it('не приймає refresh-токен як access-токен', async () => {
    const refresh = jwt.sign({ type: 'refresh' }, process.env.JWT_SECRET!, { subject: alice.id });

    const res = await request(app)
      .delete(`/api/games/${gameId}`)
      .set('Cookie', `access_token=${refresh}`);

    expect(res.status).toBe(401);
  });

  it('GET-маршрути залишаються публічними', async () => {
    const list = await request(app).get('/api/games');
    const one = await request(app).get(`/api/games/${gameId}`);
    const quick = await request(app).get('/api/games/quick');

    expect([list.status, one.status, quick.status]).toEqual([200, 200, 200]);
  });
});

describe('Власник запису', () => {
  it('POST заповнює ownerId з токена, а не з тіла запиту', async () => {
    const res = await request(app)
      .post('/api/games')
      .set('Cookie', bob.cookies)
      .send({ ...azul, title: 'Azul: Stained Glass', ownerId: alice.id });

    expect(res.status).toBe(201);
    expect(res.body.ownerId).toBe(bob.id);
  });

  it('власник може змінити гру через PATCH', async () => {
    const res = await request(app)
      .patch(`/api/games/${gameId}`)
      .set('Cookie', alice.cookies)
      .send({ playTimeMinutes: 35 });

    expect(res.status).toBe(200);
    expect(res.body.playTimeMinutes).toBe(35);
  });

  it('власник може повністю замінити гру через PUT; відсутній опис видаляється', async () => {
    const { description: _description, ...withoutDescription } = azul;

    const res = await request(app)
      .put(`/api/games/${gameId}`)
      .set('Cookie', alice.cookies)
      .send({ ...withoutDescription, maxPlayers: 3 });

    expect(res.status).toBe(200);
    expect(res.body.maxPlayers).toBe(3);
    expect(res.body).not.toHaveProperty('description');
    expect(res.body.ownerId).toBe(alice.id);
    expect(res.body.id).toBe(gameId);
  });

  it('PUT вимагає повне тіло (400 для часткового)', async () => {
    const res = await request(app)
      .put(`/api/games/${gameId}`)
      .set('Cookie', alice.cookies)
      .send({ playTimeMinutes: 30 });

    expect(res.status).toBe(400);
  });

  it('власник може видалити гру', async () => {
    await request(app).delete(`/api/games/${gameId}`).set('Cookie', alice.cookies).expect(204);
    await request(app).get(`/api/games/${gameId}`).expect(404);
  });

  it.each([
    ['PUT', (c: string[]) => request(app).put(`/api/games/${gameId}`).set('Cookie', c).send({ ...azul, playTimeMinutes: 5 })],
    ['PATCH', (c: string[]) => request(app).patch(`/api/games/${gameId}`).set('Cookie', c).send({ playTimeMinutes: 5 })],
    ['DELETE', (c: string[]) => request(app).delete(`/api/games/${gameId}`).set('Cookie', c)],
  ])('%s чужої гри → 403, дані не змінюються', async (_method, send) => {
    const res = await send(bob.cookies);

    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'You can modify only your own games' });
    const after = await request(app).get(`/api/games/${gameId}`).expect(200);
    expect(after.body.playTimeMinutes).toBe(azul.playTimeMinutes);
  });

  it.each(['put', 'patch', 'delete'] as const)(
    '%s неіснуючої гри → 404 (має пріоритет над 403)',
    async (method) => {
      const missing = new mongoose.Types.ObjectId().toString();

      const res = await request(app)
        [method](`/api/games/${missing}`)
        .set('Cookie', bob.cookies)
        .send(method === 'patch' ? { playTimeMinutes: 30 } : azul);

      expect(res.status).toBe(404);
    }
  );
});
