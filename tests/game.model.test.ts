import mongoose from 'mongoose';
import { GameModel, IGame } from '../src/models/game.model';
import { startTestDB, stopTestDB, clearTestDB } from './setup';

const validGame: Omit<IGame, 'createdAt' | 'updatedAt'> = {
  title: 'Carcassonne',
  description: 'Гра про будівництво середньовічних міст',
  minPlayers: 2,
  maxPlayers: 5,
  playTimeMinutes: 45,
  difficulty: 'easy',
  ownerId: new mongoose.Types.ObjectId(),
};

beforeAll(startTestDB);
afterEach(clearTestDB);
afterAll(stopTestDB);

describe('GameModel: saving and automatic fields', () => {
  it('saves a valid game and generates ObjectId', async () => {
    const game = await GameModel.create(validGame);

    expect(game._id).toBeInstanceOf(mongoose.Types.ObjectId);
    expect(game.title).toBe('Carcassonne');
  });

  it('sets createdAt and updatedAt automatically (timestamps)', async () => {
    const game = await GameModel.create(validGame);

    expect(game.createdAt).toBeInstanceOf(Date);
    expect(game.updatedAt).toEqual(game.createdAt);
  });

  it('updates updatedAt on change but keeps createdAt', async () => {
    const game = await GameModel.create(validGame);
    const { createdAt, updatedAt } = game;
    await new Promise((resolve) => setTimeout(resolve, 5));

    game.playTimeMinutes = 60;
    await game.save();

    expect(game.createdAt).toEqual(createdAt);
    expect(game.updatedAt.getTime()).toBeGreaterThan(updatedAt.getTime());
  });

  it('trims whitespace in title and description', async () => {
    const game = await GameModel.create({
      ...validGame,
      title: '  Carcassonne  ',
      description: '  Опис  ',
    });

    expect(game.title).toBe('Carcassonne');
    expect(game.description).toBe('Опис');
  });

  it('applies the default difficulty when the field is omitted', async () => {
    const { difficulty: _difficulty, ...withoutDifficulty } = validGame;

    const game = await GameModel.create(withoutDifficulty);

    expect(game.difficulty).toBe('medium');
  });
});

describe('GameModel: validation rules', () => {
  it.each([
    ['title', { title: undefined }],
    ['minPlayers', { minPlayers: undefined }],
    ['maxPlayers', { maxPlayers: undefined }],
    ['playTimeMinutes', { playTimeMinutes: undefined }],
  ])('requires the field %s', (field, override) => {
    const game = new GameModel({ ...validGame, ...(override as object) });

    const error = game.validateSync();

    expect(error?.errors[field]?.kind).toBe('required');
  });

  it.each([
    ['title longer than 100 characters', { title: 'x'.repeat(101) }, 'title'],
    ['description longer than 500 characters', { description: 'x'.repeat(501) }, 'description'],
    ['unknown difficulty', { difficulty: 'nightmare' }, 'difficulty'],
    ['minPlayers below 1', { minPlayers: 0 }, 'minPlayers'],
    ['maxPlayers above 20', { maxPlayers: 21 }, 'maxPlayers'],
    ['playTimeMinutes below 5', { playTimeMinutes: 1 }, 'playTimeMinutes'],
    ['playTimeMinutes above 600', { playTimeMinutes: 601 }, 'playTimeMinutes'],
  ])('rejects %s', (_case, override, field) => {
    const game = new GameModel({ ...validGame, ...(override as object) });

    const error = game.validateSync();

    expect(error?.errors[field]).toBeDefined();
  });

  it('reports the limit from the Mongoose message template', () => {
    const game = new GameModel({ ...validGame, title: 'x'.repeat(101) });

    const error = game.validateSync();

    expect(error?.errors.title?.message).toBe(
      'Назва не може бути довшою за 100 символів'
    );
  });

  it('rejects maxPlayers smaller than minPlayers (custom validator)', () => {
    const game = new GameModel({ ...validGame, minPlayers: 6, maxPlayers: 2 });

    const error = game.validateSync();

    expect(error?.errors.maxPlayers?.message).toBe(
      'maxPlayers не може бути меншим за minPlayers'
    );
  });

  it('runs schema validators on findByIdAndUpdate with runValidators', async () => {
    const game = await GameModel.create(validGame);

    await expect(
      GameModel.findByIdAndUpdate(
        game._id,
        { difficulty: 'nightmare' },
        { runValidators: true }
      )
    ).rejects.toThrow(mongoose.Error.ValidationError);
  });
});

describe('GameModel: virtuals and serialisation', () => {
  it('builds playersRange from the player bounds', () => {
    const game = new GameModel(validGame);

    expect(game.playersRange).toBe('2–5');
  });

  it('shows a single number when the bounds are equal', () => {
    const game = new GameModel({ ...validGame, minPlayers: 4, maxPlayers: 4 });

    expect(game.playersRange).toBe('4');
  });

  it('does not store the virtual field in the database', async () => {
    const game = await GameModel.create(validGame);

    const raw = await GameModel.collection.findOne({ _id: game._id });

    expect(raw).not.toHaveProperty('playersRange');
  });

  it('serialises to JSON with id and virtuals but without _id and __v', async () => {
    const game = await GameModel.create(validGame);

    const json = game.toJSON() as unknown as Record<string, unknown>;

    expect(json.id).toBe(game._id.toString());
    expect(json.playersRange).toBe('2–5');
    expect(json).not.toHaveProperty('_id');
    expect(json).not.toHaveProperty('__v');
  });
});

describe('GameModel: indexes', () => {
  it('rejects a second game with the same title', async () => {
    await GameModel.create(validGame);

    await expect(GameModel.create(validGame)).rejects.toMatchObject({ code: 11000 });
  });

  it('allows a different title', async () => {
    await GameModel.create(validGame);

    await expect(
      GameModel.create({ ...validGame, title: 'Carcassonne: Hunters' })
    ).resolves.toBeDefined();
  });
});
