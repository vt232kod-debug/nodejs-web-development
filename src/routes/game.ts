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
 * GET /api/games — список ігор з фільтрацією через query-параметри:
 *   ?difficulty=easy|medium|hard — за складністю;
 *   ?players=4 — ігри, що підтримують вказану кількість гравців;
 *   ?search=каркасон — пошук за назвою.
 * Параметри можна комбінувати. Фільтрація виконується на рівні сховища.
 */
router.get('/', (req: Request, res: Response) => {
  const filters = listGamesQuerySchema.parse(req.query);
  const games = storage.getAllGames(filters);
  res.status(200).json(games);
});

/**
 * GET /api/games/quick — додатковий маршрут предметної області:
 * швидкі ігри з тривалістю партії до 30 хвилин.
 */
router.get('/quick', (_req: Request, res: Response) => {
  const games = storage.getAllGames({ maxPlayTime: 30 });
  res.status(200).json(games);
});

/** GET /api/games/:id — отримати гру за id. */
router.get('/:id', (req: Request<{ id: string }>, res: Response) => {
  const game = storage.getGameById(req.params.id);
  if (!game) {
    throw new NotFoundError(`Game with id ${req.params.id} not found`);
  }
  res.status(200).json(game);
});

/** POST /api/games — створити гру. */
router.post('/', validate(createGameSchema), (req: Request, res: Response) => {
  const game = storage.createGame(req.body);
  res.status(201).json(game);
});

/** PATCH /api/games/:id — частково оновити гру. */
router.patch(
  '/:id',
  validate(updateGameSchema),
  (req: Request<{ id: string }>, res: Response) => {
    const game = storage.updateGame(req.params.id, req.body);
    if (!game) {
      throw new NotFoundError(`Game with id ${req.params.id} not found`);
    }
    res.status(200).json(game);
  }
);

/** DELETE /api/games/:id — видалити гру. */
router.delete('/:id', (req: Request<{ id: string }>, res: Response) => {
  const deleted = storage.deleteGame(req.params.id);
  if (!deleted) {
    throw new NotFoundError(`Game with id ${req.params.id} not found`);
  }
  res.status(204).send();
});

export default router;
