import { Router, Request, Response } from 'express';
import {
  createGameSchema,
  updateGameSchema,
  listGamesQuerySchema,
} from '../schemas/game.schema';
import * as storage from '../storage/game';
import { validate } from '../middleware/validate';
import { NotFoundError } from '../middleware/errors';

const router = Router();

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

/** POST /api/games — створити гру. */
router.post('/', validate(createGameSchema), async (req: Request, res: Response) => {
  const game = await storage.createGame(req.body);
  res.status(201).json(game);
});

/** PATCH /api/games/:id — частково оновити гру. */
router.patch(
  '/:id',
  validate(updateGameSchema),
  async (req: Request<{ id: string }>, res: Response) => {
    const game = await storage.updateGame(req.params.id, req.body);
    if (!game) {
      throw new NotFoundError(`Game with id ${req.params.id} not found`);
    }
    res.status(200).json(game);
  }
);

/** DELETE /api/games/:id — видалити гру. */
router.delete('/:id', async (req: Request<{ id: string }>, res: Response) => {
  const deleted = await storage.deleteGame(req.params.id);
  if (!deleted) {
    throw new NotFoundError(`Game with id ${req.params.id} not found`);
  }
  res.status(204).send();
});

export default router;
