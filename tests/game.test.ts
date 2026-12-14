import request from 'supertest';
import app from '../src/app';
import { resetGames } from '../src/storage/game';
import { CreateGameInput } from '../src/schemas/game.schema';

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

async function createGame(input: CreateGameInput): Promise<string> {
  const res = await request(app).post('/api/games').send(input).expect(201);
  return res.body.id;
}

beforeEach(() => {
  resetGames();
});

describe('POST /api/games', () => {
  it('creates a game and returns 201 with server fields', async () => {
    const res = await request(app)
      .post('/api/games')
      .send(catan)
      .expect(201)
      .expect('Content-Type', /application\/json/);

    expect(res.body).toMatchObject(catan);
    expect(res.body).toHaveProperty('id');
    expect(res.body).toHaveProperty('createdAt');
    expect(res.body).toHaveProperty('updatedAt');
  });

  it('returns 400 with issues when required fields are missing', async () => {
    const res = await request(app)
      .post('/api/games')
      .send({ title: 'Безіменна' })
      .expect(400);

    expect(res.body.error).toBe('Validation failed');
    expect(res.body.issues.length).toBeGreaterThan(0);
  });

  it('returns 400 (not 500) for a malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/games')
      .set('Content-Type', 'application/json')
      .send('{"title":')
      .expect(400);

    expect(res.body.error).toBe('Invalid JSON body');
  });

  it('returns 400 for an invalid difficulty value', async () => {
    const res = await request(app)
      .post('/api/games')
      .send({ ...catan, difficulty: 'nightmare' })
      .expect(400);

    expect(res.body.issues.some((i: { path: string }) => i.path === 'difficulty')).toBe(true);
  });

  it('returns 400 when playTimeMinutes is out of range', async () => {
    await request(app)
      .post('/api/games')
      .send({ ...catan, playTimeMinutes: 2 })
      .expect(400);
  });
});

describe('GET /api/games', () => {
  it('returns an empty array when storage is empty', async () => {
    const res = await request(app).get('/api/games').expect(200);
    expect(res.body).toEqual([]);
  });

  it('returns all created games', async () => {
    await createGame(catan);
    await createGame(uno);

    const res = await request(app).get('/api/games').expect(200);
    expect(res.body).toHaveLength(2);
  });
});

describe('GET /api/games/:id', () => {
  it('returns the game by id', async () => {
    const id = await createGame(catan);

    const res = await request(app).get(`/api/games/${id}`).expect(200);
    expect(res.body).toMatchObject({ id, title: 'Catan' });
  });

  it('returns 404 for a non-existent id', async () => {
    const res = await request(app).get('/api/games/missing-id').expect(404);
    expect(res.body).toHaveProperty('error');
  });
});

describe('PATCH /api/games/:id', () => {
  it('partially updates a game and refreshes updatedAt', async () => {
    const id = await createGame(catan);
    const before = await request(app).get(`/api/games/${id}`).expect(200);

    // Невелика пауза, щоб нова мітка часу гарантовано відрізнялась від старої
    await new Promise((resolve) => setTimeout(resolve, 10));

    const res = await request(app)
      .patch(`/api/games/${id}`)
      .send({ title: 'Catan: Seafarers', maxPlayers: 6 })
      .expect(200);

    expect(res.body.title).toBe('Catan: Seafarers');
    expect(res.body.maxPlayers).toBe(6);
    expect(res.body.minPlayers).toBe(3); // незмінене поле збережено
    expect(res.body.createdAt).toBe(before.body.createdAt);
    expect(new Date(res.body.updatedAt).getTime()).toBeGreaterThan(
      new Date(before.body.updatedAt).getTime()
    );
  });

  it('returns 400 for invalid update data', async () => {
    const id = await createGame(catan);

    await request(app)
      .patch(`/api/games/${id}`)
      .send({ minPlayers: 0 })
      .expect(400);
  });

  it('returns 404 when updating a non-existent game', async () => {
    await request(app)
      .patch('/api/games/missing-id')
      .send({ title: 'Нова назва' })
      .expect(404);
  });
});

describe('DELETE /api/games/:id', () => {
  it('deletes a game and returns 204 without a body', async () => {
    const id = await createGame(catan);

    const res = await request(app).delete(`/api/games/${id}`).expect(204);
    expect(res.body).toEqual({});

    await request(app).get(`/api/games/${id}`).expect(404);
  });

  it('returns 404 when deleting a non-existent game', async () => {
    await request(app).delete('/api/games/missing-id').expect(404);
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

    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('UNO');
  });

  it('filters by supported player count', async () => {
    const res = await request(app).get('/api/games?players=6').expect(200);

    expect(res.body).toHaveLength(2);
    const titles = res.body.map((g: { title: string }) => g.title);
    expect(titles).toContain('UNO');
    expect(titles).toContain('Twilight Imperium');
  });

  it('searches by title substring (case-insensitive)', async () => {
    const res = await request(app).get('/api/games?search=cat').expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('Catan');
  });

  it('combines several filters', async () => {
    const res = await request(app)
      .get('/api/games?players=4&difficulty=medium')
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('Catan');
  });

  it('combines all three filters at once', async () => {
    const res = await request(app)
      .get('/api/games?players=4&difficulty=medium&search=cat')
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].title).toBe('Catan');
  });

  it('returns an empty list when no game matches the filters', async () => {
    const res = await request(app)
      .get('/api/games?difficulty=hard&search=uno')
      .expect(200);

    expect(res.body).toEqual([]);
  });

  it('returns 400 for an invalid players value', async () => {
    const res = await request(app).get('/api/games?players=abc').expect(400);
    expect(res.body.error).toBe('Validation failed');
  });

  it('returns 400 for an unknown difficulty value', async () => {
    await request(app).get('/api/games?difficulty=extreme').expect(400);
  });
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
