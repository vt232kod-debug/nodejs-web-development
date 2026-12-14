# Звіт — Лабораторна робота №3

**Тема:** REST API з Express.js та інтеграційне тестування

**Сутність:** настільна гра (board game) — власна предметна область,
не повторює приклад з лекції.

## Структура проєкту

```
lab3/
├── src/
│   ├── schemas/game.schema.ts    # Zod-схеми та типи через z.infer
│   ├── storage/game.ts           # in-memory сховище на Map + фільтрація
│   ├── routes/game.ts            # CRUD-маршрути Express Router
│   ├── middleware/
│   │   ├── validate.ts           # middleware валідації тіла запиту
│   │   ├── errorHandler.ts       # єдиний обробник помилок
│   │   └── errors.ts             # AppError, NotFoundError
│   ├── app.ts                    # конфігурація Express (без listen)
│   └── server.ts                 # запуск сервера (listen)
├── tests/game.test.ts            # 24 інтеграційні тести (Supertest)
├── tsconfig.json
├── jest.config.js
└── package.json
```

## Запуск

```bash
npm install
npm run dev              # сервер на http://localhost:3000 (ts-node)
npm run build            # компіляція
npm test                 # інтеграційні тести
npm run test:coverage    # тести з покриттям
```

## Завдання 2 — Схеми та типи

`createGameSchema` (Zod):

| Поле | Тип | Обмеження |
|---|---|---|
| `title` | string | 1–100 символів, обов'язкове |
| `description` | string | до 500 символів, опціональне |
| `minPlayers` | number | ціле, 1–20 |
| `maxPlayers` | number | ціле, 1–20 |
| `playTimeMinutes` | number | ціле, 5–600 |
| `difficulty` | enum | `easy` \| `medium` \| `hard` |

Додаткові поля змістовні: кількість гравців визначає, чи підійде гра
компанії; тривалість партії та складність — ключові атрибути при виборі гри.

- `updateGameSchema = createGameSchema.partial()` — всі поля опціональні.
- Тип `Game` виводиться через `z.infer<typeof createGameSchema>` і
  розширюється серверними полями `id`, `createdAt`, `updatedAt`.
- Query-параметри теж валідуються Zod-схемою `listGamesQuerySchema`
  (`z.coerce.number()` для `players`) — жодної ручної валідації через `if`.

## Завдання 3 — Сховище (in-memory)

Модуль `storage/game.ts` працює з `Map<string, Game>`:

- `getAllGames(filters)` — повертає всі записи, застосовуючи опціональні
  фільтри **на рівні сховища** (difficulty, players, search, maxPlayTime);
- `getGameById(id)` — запис або `undefined`;
- `createGame(input)` — генерує `id` через `crypto.randomUUID()`,
  виставляє `createdAt`/`updatedAt`;
- `updateGame(id, patch)` — злиття полів + оновлення `updatedAt`;
- `deleteGame(id)` — повертає `boolean`;
- `resetGames()` — скидання стану для ізоляції тестів (`beforeEach`).

## Завдання 4 — Маршрути та middleware

| Маршрут | Успіх | Помилки |
|---|---|---|
| `GET /api/games` | 200, масив | 400 — невалідні query-параметри |
| `GET /api/games/quick` | 200, ігри ≤ 30 хв | — |
| `GET /api/games/:id` | 200 | 404 — не знайдено |
| `POST /api/games` | 201, створений об'єкт | 400 — невалідне тіло |
| `PATCH /api/games/:id` | 200, оновлений об'єкт | 400 / 404 |
| `DELETE /api/games/:id` | 204, без тіла | 404 |

- `validate(schema)` — парсить `req.body` через `schema.parse()`;
  `ZodError` передається в `errorHandler` через `next(err)`.
- `errorHandler` (4 параметри, реєструється останнім) розрізняє:
  `ZodError` → 400 з масивом `issues` (поле + повідомлення);
  `AppError`/`NotFoundError` → власний статус (404);
  невалідний JSON у тілі запиту (помилка `express.json()`) → 400;
  решта → 500.

## Завдання 5 — app.ts та server.ts

`app.ts` створює і налаштовує Express (cors → express.json → роутер →
errorHandler останнім) і **не викликає** `listen()` — завдяки цьому
Supertest працює з app напряму. `server.ts` імпортує app і запускає сервер.

## Завдання 6 — Інтеграційні тести

24 тести Supertest, `beforeEach` скидає сховище (`resetGames()`):

- POST: створення (201, серверні поля), відсутні поля (400 + issues),
  невалідний JSON (400, а не 500), невалідний enum (400), число поза діапазоном (400);
- GET списку: порожнє сховище, всі записи;
- GET за id: успіх, 404;
- PATCH: часткове оновлення (незмінені поля збережено, `createdAt` не змінюється,
  `updatedAt` стає строго пізнішим за попередній), невалідні дані (400), 404;
- DELETE: 204 без тіла + подальший GET дає 404; 404 для неіснуючого id;
- перевіряються статус-коди, структура відповіді та заголовок
  `Content-Type: application/json`.

## Завдання 7 — Фільтрація через query-параметри

Реалізовано на рівні сховища (3 параметри, комбінуються):

- `?difficulty=easy|medium|hard` — за складністю;
- `?players=6` — ігри, що підтримують 6 гравців (`minPlayers ≤ 6 ≤ maxPlayers`);
- `?search=cat` — пошук за підрядком назви без урахування регістру.

Тести: кожен параметр окремо, комбінації (`players=4&difficulty=medium` та всі три
параметри разом),
порожній результат, невалідні значення (400).

**Додатковий маршрут предметної області:** `GET /api/games/quick` —
швидкі ігри з партією до 30 хвилин (аналог `GET /recipes/quick`).
Покритий двома тестами.

## Результат

```
Test Suites: 1 passed, 1 total
Tests:       24 passed, 24 total
```

Ручна перевірка через curl: `POST` повертає 201 зі згенерованим `id`,
`GET /api/games/quick` повертає лише короткі ігри, неіснуючий id — 404.
