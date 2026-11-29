import { FilterQuery, SortOrder } from 'mongoose';
import { GameModel, GameDocument, IGame } from '../models/game.model';
import {
  CreateGameInput,
  UpdateGameInput,
  ListGamesQuery,
} from '../schemas/game.schema';

/** Максимальна тривалість партії, за якої гра вважається «швидкою», хв. */
export const QUICK_GAME_MINUTES = 30;

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface GameList {
  data: GameDocument[];
  pagination: Pagination;
}

/** Екранує символи regex, щоб пошуковий рядок не став шаблоном. */
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Перетворює query-параметри на умови Mongoose-запиту. */
function buildFilter(query: Partial<ListGamesQuery>): FilterQuery<IGame> {
  const filter: FilterQuery<IGame> = {};

  if (query.difficulty !== undefined) {
    filter.difficulty = query.difficulty;
  }
  // Гра підходить, якщо minPlayers ≤ players ≤ maxPlayers
  if (query.players !== undefined) {
    filter.minPlayers = { $lte: query.players };
    filter.maxPlayers = { $gte: query.players };
  }
  if (query.search !== undefined) {
    filter.title = { $regex: escapeRegex(query.search), $options: 'i' };
  }

  return filter;
}

/** '-createdAt' → { createdAt: -1 } */
function buildSort(sort: string): Record<string, SortOrder> {
  return sort.startsWith('-') ? { [sort.slice(1)]: -1 } : { [sort]: 1 };
}

export async function getAllGames(query: ListGamesQuery): Promise<GameList> {
  const filter = buildFilter(query);
  const { page, limit } = query;

  // Вибірку сторінки та підрахунок загальної кількості виконуємо паралельно
  const [data, total] = await Promise.all([
    GameModel.find(filter)
      .sort(buildSort(query.sort))
      .skip((page - 1) * limit)
      .limit(limit),
    GameModel.countDocuments(filter),
  ]);

  return {
    data,
    pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
  };
}

/** Швидкі ігри — партія до QUICK_GAME_MINUTES хвилин, найкоротші першими. */
export function getQuickGames(): Promise<GameDocument[]> {
  return GameModel.find({ playTimeMinutes: { $lte: QUICK_GAME_MINUTES } })
    .sort({ playTimeMinutes: 1 })
    .exec();
}

export function getGameById(id: string): Promise<GameDocument | null> {
  return GameModel.findById(id).exec();
}

/** Створює гру; власником стає автентифікований користувач. */
export function createGame(input: CreateGameInput, ownerId: string): Promise<GameDocument> {
  return GameModel.create({ ...input, ownerId });
}

/**
 * Повна заміна даних гри (PUT). id, ownerId і createdAt зберігаються,
 * необов'язкові поля, яких немає у запиті, видаляються.
 * Документ передає маршрут: він уже завантажив його для перевірки власника.
 */
export async function replaceGame(
  game: GameDocument,
  input: CreateGameInput
): Promise<GameDocument> {
  game.set({ description: undefined, ...input });
  return game.save();
}

/**
 * Часткове оновлення гри (PATCH).
 * Оновлюємо через save(), а не findByIdAndUpdate: лише у цьому випадку
 * валідатори схеми бачать документ цілком. Інакше перевірка
 * «maxPlayers ≥ minPlayers» не мала б доступу до поля, якого немає в патчі.
 */
export async function updateGame(
  game: GameDocument,
  patch: UpdateGameInput
): Promise<GameDocument> {
  game.set(patch);
  return game.save();
}

/** Видаляє гру. */
export async function deleteGame(game: GameDocument): Promise<void> {
  await game.deleteOne();
}
