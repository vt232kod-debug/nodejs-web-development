import { z } from 'zod';

/**
 * Сутність: настільна гра (board game).
 *
 * Схема створення: обов'язкова назва, опціональний опис
 * та змістовні атрибути гри — кількість гравців, тривалість партії
 * і складність правил.
 */
export const createGameSchema = z.object({
  title: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
  minPlayers: z.number().int().min(1).max(20),
  maxPlayers: z.number().int().min(1).max(20),
  playTimeMinutes: z.number().int().min(5).max(600),
  difficulty: z.enum(['easy', 'medium', 'hard']),
});

/** Схема оновлення — всі поля опціональні. */
export const updateGameSchema = createGameSchema.partial();

/** Поля, за якими дозволено сортування. */
export const SORT_FIELDS = ['title', 'playTimeMinutes', 'createdAt'] as const;

/**
 * Query-параметри GET /api/games: фільтрація, сортування та пагінація.
 * Конвенція сортування: назва поля, префікс «-» — за спаданням (?sort=-createdAt).
 */
export const listGamesQuerySchema = z.object({
  difficulty: z.enum(['easy', 'medium', 'hard']).optional(),
  players: z.coerce.number().int().min(1).optional(),
  search: z.string().min(1).optional(),
  sort: z
    .enum([...SORT_FIELDS, ...SORT_FIELDS.map((f) => `-${f}` as const)])
    .default('-createdAt'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

export type CreateGameInput = z.infer<typeof createGameSchema>;
export type UpdateGameInput = z.infer<typeof updateGameSchema>;
export type ListGamesQuery = z.infer<typeof listGamesQuerySchema>;
