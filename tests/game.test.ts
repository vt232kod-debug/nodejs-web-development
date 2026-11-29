import mongoose from 'mongoose';
import request from 'supertest';
import app from '../src/app';
import { CreateGameInput } from '../src/schemas/game.schema';
import * as storage from '../src/storage/game';
import { startTestDB, stopTestDB, clearTestDB } from './setup';
import { registerAndLogin } from './helpers';

const catan: CreateGameInput = {
  title: 'Catan',
  description: 'Класична гра про колонізацію острова',
  minPlayers: 3,
  maxPlayers: 4,
  playTimeMinutes: 90,
  difficulty: 'medium',
};

const uno: CreateGameInput = {
  title: 'UNO',
  minPlayers: 2,
  maxPlayers: 10,
  playTimeMinutes: 20,
  difficulty: 'easy',
};

const twilightImperium: CreateGameInput = {
  title: 'Twilight Imperium',
  description: 'Епічна космічна стратегія на цілий день',
  minPlayers: 3,
  maxPlayers: 6,
  playTimeMinutes: 480,
  difficulty: 'hard',
};

/** Валідний ObjectId, якого немає в базі. */
const missingId = new mongoose.Types.ObjectId().toString();

async function createGame(input: CreateGameInput): Promise<string> {
  const res = await request(app).post('/api/games').set('Cookie', cookies).send(input).expect(201);
  return res.body.id;
}

const titlesOf = (body: { data: { title: string }[] }): string[] =>
  body.data.map((game) => game.title);

/** Cookies автентифікованого користувача: змінні маршрути вимагають логіну. */
let cookies: string[] = [];

beforeAll(startTestDB);
beforeEach(async () => {
  ({ cookies } = await registerAndLogin());
});
afterEach(clearTestDB);
afterAll(stopTestDB);

describe('POST /api/games', () => {
  it('creates a game and returns 201 with server fields', async () => {
    const res = await request(app)
      .post('/api/games').set('Cookie', cookies)
      .send(catan)
      .expect(201)
      .expect('Content-Type', /application\/json/);

    expect(res.body).toMatchObject(catan);
    expect(mongoose.isValidObjectId(res.body.id)).toBe(true);
    expect(res.body).not.toHaveProperty('_id');
    expect(res.body).toHaveProperty('createdAt');
    expect(res.body).toHaveProperty('updatedAt');
    expect(res.body.playersRange).toBe('3–4');
  });

  it('stores the document in MongoDB', async () => {
    const id = await createGame(catan);

    const raw = await mongoose.connection
      .collection('games')
      .findOne({ _id: new mongoose.Types.ObjectId(id) });

    expect(raw?.title).toBe('Catan');
  });

  it('returns 400 with issues when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/games').set('Cookie', cookies)
      .send({ title: 'Безіменна' })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.issues.length).toBeGreaterThan(0);
  });

  it('returns 400 for an invalid difficulty value', async () => {
    const res = await request(app)
      .post('/api/games').set('Cookie', cookies)
      .send({ ...catan, difficulty: 'nightmare' })
      .expect(400);

    expect(res.body.issues.some((i: { path: string }) => i.path === 'difficulty')).toBe(
      true
    );
  });

  it('returns 400 when playTimeMinutes is out of range', async () => {
    await request(app)
      .post('/api/games').set('Cookie', cookies)
      .send({ ...catan, playTimeMinutes: 2 })
      .expect(400);
  });

  it('returns 409 when a game with the same title already exists', async () => {
    await createGame(catan);

    const res = await request(app).post('/api/games').set('Cookie', cookies).send(catan).expect(409);

    expect(res.body.fields).toEqual({ title: 'Catan' });
  });
});

describe('GET /api/games', () => {
  it('returns an empty page when the collection is empty', async () => {
    const res = await request(app).get('/api/games').expect(200);

    expect(res.body).toEqual({
      data: [],
      pagination: { page: 1, limit: 10, total: 0, totalPages: 0 },
    });
  });

  it('returns all created games, newest first by default', async () => {
    await createGame(catan);
    await createGame(uno);

    const res = await request(app).get('/api/games').expect(200);

    expect(res.body.data).toHaveLength(2);
    expect(titlesOf(res.body)).toEqual(['UNO', 'Catan']);
    expect(res.body.pagination.total).toBe(2);
  });
});

describe('GET /api/games/:id', () => {
  it('returns the game by id', async () => {
    const id = await createGame(catan);

    const res = await request(app).get(`/api/games/${id}`).expect(200);

    expect(res.body).toMatchObject({ id, title: 'Catan' });
  });

  it('returns 404 for a valid but non-existent ObjectId', async () => {
    const res = await request(app).get(`/api/games/${missingId}`).expect(404);

    expect(res.body).toHaveProperty('error');
  });

  it('returns 400 for a malformed id', async () => {
    const res = await request(app).get('/api/games/not-an-object-id').expect(400);

    expect(res.body.value).toBe('not-an-object-id');
  });
});

describe('PATCH /api/games/:id', () => {
  it('partially updates a game and refreshes updatedAt', async () => {
    const id = await createGame(catan);

    const res = await request(app)
      .patch(`/api/games/${id}`).set('Cookie', cookies)
      .send({ title: 'Catan: Seafarers', maxPlayers: 6 })
      .expect(200);

    expect(res.body.title).toBe('Catan: Seafarers');
    expect(res.body.maxPlayers).toBe(6);
    expect(res.body.minPlayers).toBe(3); // незмінене поле збережено
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThanOrEqual(
      new Date(res.body.createdAt).getTime()
    );
  });

  it('returns 400 for invalid update data', async () => {
    const id = await createGame(catan);

    await request(app).patch(`/api/games/${id}`).set('Cookie', cookies).send({ minPlayers: 0 }).expect(400);
  });

  it('returns 400 when the update breaks a schema validator', async () => {
    const id = await createGame(catan);

    const res = await request(app)
      .patch(`/api/games/${id}`).set('Cookie', cookies)
      .send({ maxPlayers: 1 })
      .expect(400);

    expect(res.body.error).toBe('Document validation failed');
  });

  it('returns 409 when the update duplicates another title', async () => {
    await createGame(catan);
    const id = await createGame(uno);

    await request(app).patch(`/api/games/${id}`).set('Cookie', cookies).send({ title: 'Catan' }).expect(409);
  });

  it('returns 404 when updating a non-existent game', async () => {
    await request(app)
      .patch(`/api/games/${missingId}`).set('Cookie', cookies)
      .send({ title: 'Нова назва' })
      .expect(404);
  });
});

describe('DELETE /api/games/:id', () => {
  it('deletes a game and returns 204 without a body', async () => {
    const id = await createGame(catan);

    const res = await request(app).delete(`/api/games/${id}`).set('Cookie', cookies).expect(204);
    expect(res.body).toEqual({});

    await request(app).get(`/api/games/${id}`).expect(404);
  });

  it('returns 404 when deleting a non-existent game', async () => {
    await request(app).delete(`/api/games/${missingId}`).set('Cookie', cookies).expect(404);
  });
});

describe('GET /api/games — фільтрація через query-параметри', () => {
  beforeEach(async () => {
    await createGame(catan); // medium, 3–4 гравці, 90 хв
    await createGame(uno); // easy, 2–10 гравців, 20 хв
    await createGame(twilightImperium); // hard, 3–6 гравців, 480 хв
  });

  it('filters by difficulty', async () => {
    const res = await request(app).get('/api/games?difficulty=easy').expect(200);

    expect(titlesOf(res.body)).toEqual(['UNO']);
  });

  it('filters by supported player count', async () => {
    const res = await request(app).get('/api/games?players=6').expect(200);

    expect(titlesOf(res.body).sort()).toEqual(['Twilight Imperium', 'UNO']);
  });

  it('searches by title substring (case-insensitive)', async () => {
    const res = await request(app).get('/api/games?search=cat').expect(200);

    expect(titlesOf(res.body)).toEqual(['Catan']);
  });

  it('escapes regex characters in the search string', async () => {
    const res = await request(app).get('/api/games?search=.%2A').expect(200);

    expect(res.body.data).toEqual([]);
  });

  it('combines several filters', async () => {
    const res = await request(app)
      .get('/api/games?players=4&difficulty=medium')
      .expect(200);

    expect(titlesOf(res.body)).toEqual(['Catan']);
  });

  it('returns an empty list when no game matches the filters', async () => {
    const res = await request(app)
      .get('/api/games?difficulty=hard&search=uno')
      .expect(200);

    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.total).toBe(0);
  });

  it('returns 400 for an invalid players value', async () => {
    const res = await request(app).get('/api/games?players=abc').expect(400);

    expect(res.body.error).toBe('Validation failed');
  });

  it('returns 400 for an unknown difficulty value', async () => {
    await request(app).get('/api/games?difficulty=extreme').expect(400);
  });
});

describe('GET /api/games — сортування', () => {
  beforeEach(async () => {
    await createGame(catan);
    await createGame(uno);
    await createGame(twilightImperium);
  });

  it('sorts by play time ascending', async () => {
    const res = await request(app).get('/api/games?sort=playTimeMinutes').expect(200);

    expect(res.body.data.map((g: { playTimeMinutes: number }) => g.playTimeMinutes)).toEqual(
      [20, 90, 480]
    );
  });

  it('sorts by title descending with the "-" prefix', async () => {
    const res = await request(app).get('/api/games?sort=-title').expect(200);

    expect(titlesOf(res.body)).toEqual(['UNO', 'Twilight Imperium', 'Catan']);
  });

  it('returns 400 for a field that is not allowed for sorting', async () => {
    await request(app).get('/api/games?sort=-description').expect(400);
  });
});

describe('GET /api/games — пагінація', () => {
  beforeEach(async () => {
    await createGame(catan);
    await createGame(uno);
    await createGame(twilightImperium);
  });

  it('returns the requested page with metadata', async () => {
    const res = await request(app)
      .get('/api/games?sort=playTimeMinutes&page=2&limit=2')
      .expect(200);

    expect(titlesOf(res.body)).toEqual(['Twilight Imperium']);
    expect(res.body.pagination).toEqual({ page: 2, limit: 2, total: 3, totalPages: 2 });
  });

  it('returns an empty page beyond the last one', async () => {
    const res = await request(app).get('/api/games?page=9&limit=2').expect(200);

    expect(res.body.data).toEqual([]);
    expect(res.body.pagination.totalPages).toBe(2);
  });

  it('counts the total with filters applied', async () => {
    const res = await request(app).get('/api/games?players=3&limit=1').expect(200);

    expect(res.body.data).toHaveLength(1);
    expect(res.body.pagination).toEqual({ page: 1, limit: 1, total: 3, totalPages: 3 });
  });

  it.each([['?page=0'], ['?limit=0'], ['?limit=101'], ['?page=1.5']])(
    'returns 400 for invalid pagination %s',
    async (query) => {
      await request(app).get(`/api/games${query}`).expect(400);
    }
  );
});

describe('GET /api/games/quick — додатковий маршрут', () => {
  it('returns only games with play time up to 30 minutes', async () => {
    await createGame(catan);
    await createGame(uno);
    await createGame(twilightImperium);

    const res = await request(app).get('/api/games/quick').expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0]).toMatchObject({ title: 'UNO', playTimeMinutes: 20 });
  });

  it('returns an empty array when there are no quick games', async () => {
    await createGame(catan);

    const res = await request(app).get('/api/games/quick').expect(200);

    expect(res.body).toEqual([]);
  });
});

describe('Обробка неочікуваних помилок', () => {
  it('returns 500 when the storage layer fails unexpectedly', async () => {
    jest
      .spyOn(storage, 'getGameById')
      .mockRejectedValueOnce(new Error('connection lost'));
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

    const res = await request(app).get(`/api/games/${missingId}`).expect(500);

    expect(res.body).toEqual({ error: 'Internal server error' });
    errorSpy.mockRestore();
  });
});
