import { Router, Request, Response } from 'express';
import {
  createGameSchema,
  updateGameSchema,
  listGamesQuerySchema,
} from '../schemas/game.schema';
import * as storage from '../storage/game';
import { GameDocument } from '../models/game.model';
import { validate } from '../middleware/validate';
import { requireAuth } from '../middleware/requireAuth';
import { ForbiddenError, NotFoundError } from '../middleware/errors';

const router = Router();

/**
 * Політика доступу:
 *   читання (GET) — публічне, каталог може переглядати будь-хто;
 *   створення (POST) — лише автентифікований користувач (requireAuth);
 *   зміна та видалення (PUT, PATCH, DELETE) — лише власник запису.
 */

/**
 * Завантажує гру і перевіряє, що вона належить поточному користувачу.
 * Спочатку 404 (гри немає), потім 403 (гра чужа).
 */
async function getOwnGame(id: string, userId: string | undefined): Promise<GameDocument> {
  const game = await storage.getGameById(id);
  if (!game) {
    throw new NotFoundError(`Game with id ${id} not found`);
  }
  if (game.ownerId.toString() !== userId) {
    throw new ForbiddenError('You can modify only your own games');
  }
  return game;
}

/**
 * GET /api/games — список ігор:
 *   фільтрація: ?difficulty=easy|medium|hard, ?players=4, ?search=catan;
 *   сортування: ?sort=title|playTimeMinutes|createdAt (префікс «-» — за спаданням);
 *   пагінація:  ?page=1&limit=10.
 * Параметри можна комбінувати. Вся логіка запиту — на рівні сховища.
 */
router.get('/', async (req: Request, res: Response) => {
  const query = listGamesQuerySchema.parse(req.query);
  const result = await storage.getAllGames(query);
  res.status(200).json(result);
});

/**
 * GET /api/games/quick — додатковий маршрут предметної області:
 * швидкі ігри з тривалістю партії до 30 хвилин.
 * Оголошений до /:id, інакше «quick» був би прийнятий за ідентифікатор.
 */
router.get('/quick', async (_req: Request, res: Response) => {
  const games = await storage.getQuickGames();
  res.status(200).json(games);
});

/** GET /api/games/:id — отримати гру за id. */
router.get('/:id', async (req: Request<{ id: string }>, res: Response) => {
  const game = await storage.getGameById(req.params.id);
  if (!game) {
    throw new NotFoundError(`Game with id ${req.params.id} not found`);
  }
  res.status(200).json(game);
});

/** POST /api/games — створити гру; власником стає поточний користувач. */
router.post(
  '/',
  requireAuth,
  validate(createGameSchema),
  async (req: Request, res: Response) => {
    // requireAuth гарантує, що userId заповнений
    const game = await storage.createGame(req.body, req.userId!);
    res.status(201).json(game);
  }
);

/** PUT /api/games/:id — повністю замінити дані гри (лише власник). */
router.put(
  '/:id',
  requireAuth,
  validate(createGameSchema),
  async (req: Request<{ id: string }>, res: Response) => {
    const game = await getOwnGame(req.params.id, req.userId);
    res.status(200).json(await storage.replaceGame(game, req.body));
  }
);

/** PATCH /api/games/:id — частково оновити гру (лише власник). */
router.patch(
  '/:id',
  requireAuth,
  validate(updateGameSchema),
  async (req: Request<{ id: string }>, res: Response) => {
    const game = await getOwnGame(req.params.id, req.userId);
    res.status(200).json(await storage.updateGame(game, req.body));
  }
);

/** DELETE /api/games/:id — видалити гру (лише власник). */
router.delete('/:id', requireAuth, async (req: Request<{ id: string }>, res: Response) => {
  const game = await getOwnGame(req.params.id, req.userId);
  await storage.deleteGame(game);
  res.status(204).send();
});

export default router;
