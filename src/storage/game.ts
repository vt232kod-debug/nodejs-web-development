import { randomUUID } from 'crypto';
import { CreateGameInput, UpdateGameInput, Game } from '../schemas/game.schema';

/** In-memory сховище на основі Map. */
const games = new Map<string, Game>();

/**
 * Фільтри рівня сховища. Коли сховище буде замінено на базу даних,
 * ці параметри природно перетворяться на умови запиту.
 */
export interface GameFilters {
  /** Складність правил. */
  difficulty?: Game['difficulty'];
  /** Кількість гравців, яку має підтримувати гра (minPlayers ≤ players ≤ maxPlayers). */
  players?: number;
  /** Пошук за підрядком назви (без урахування регістру). */
  search?: string;
  /** Максимальна тривалість партії у хвилинах. */
  maxPlayTime?: number;
}

export function getAllGames(filters: GameFilters = {}): Game[] {
  let result = [...games.values()];

  if (filters.difficulty !== undefined) {
    result = result.filter((game) => game.difficulty === filters.difficulty);
  }
  if (filters.players !== undefined) {
    const players = filters.players;
    result = result.filter(
      (game) => game.minPlayers <= players && players <= game.maxPlayers
    );
  }
  if (filters.search !== undefined) {
    const query = filters.search.toLowerCase();
    result = result.filter((game) => game.title.toLowerCase().includes(query));
  }
  if (filters.maxPlayTime !== undefined) {
    const maxPlayTime = filters.maxPlayTime;
    result = result.filter((game) => game.playTimeMinutes <= maxPlayTime);
  }

  return result;
}

export function getGameById(id: string): Game | undefined {
  return games.get(id);
}

export function createGame(input: CreateGameInput): Game {
  const now = new Date();
  const game: Game = {
    ...input,
    id: randomUUID(),
    createdAt: now,
    updatedAt: now,
  };
  games.set(game.id, game);
  return game;
}

export function updateGame(id: string, patch: UpdateGameInput): Game | undefined {
  const existing = games.get(id);
  if (!existing) {
    return undefined;
  }

  const updated: Game = {
    ...existing,
    ...patch,
    updatedAt: new Date(),
  };
  games.set(id, updated);
  return updated;
}

export function deleteGame(id: string): boolean {
  return games.delete(id);
}

/** Скидання стану сховища — для ізоляції тестів. */
export function resetGames(): void {
  games.clear();
}
