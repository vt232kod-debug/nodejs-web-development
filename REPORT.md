# Звіт — Лабораторна робота №4

**Тема:** MongoDB та Mongoose: міграція REST API на базу даних

**Сутність:** настільна гра (board game) — та сама предметна область, що в лаб. 3.

## Структура проєкту

```
lab4/
├── src/
│   ├── config/database.ts        # підключення до MongoDB + обробники подій
│   ├── models/game.model.ts      # Mongoose-схема, валідатори, virtual, індекси
│   ├── schemas/game.schema.ts    # Zod-схеми (HTTP-валідація) + query-параметри
│   ├── storage/game.ts           # CRUD через Mongoose Model (замість Map)
│   ├── routes/game.ts            # CRUD-маршрути Express Router
│   ├── middleware/
│   │   ├── validate.ts           # middleware валідації тіла запиту
│   │   ├── errorHandler.ts       # Zod + CastError + ValidationError + 11000
│   │   └── errors.ts             # AppError, NotFoundError
│   ├── app.ts                    # конфігурація Express (без listen)
│   └── server.ts                 # підключення до БД → listen → graceful shutdown
├── tests/
│   ├── setup.ts                  # mongodb-memory-server: start/stop/clear
│   ├── game.model.test.ts        # 25 unit-тестів моделі
│   ├── game.test.ts              # 40 інтеграційних тестів API
│   └── database.test.ts          # 3 тести модуля підключення
├── .env.example                  # шаблон змінних (без паролів)
├── tsconfig.json
├── jest.config.js
└── package.json
```

## Запуск

```bash
npm install
cp .env.example .env     # вписати власний рядок підключення MongoDB Atlas
npm run dev              # сервер на http://localhost:3000
npm test                 # 68 тестів (працюють на MongoDB у пам'яті, Atlas не потрібен)
npm run test:coverage    # покриття 100%
```

## Завдання 1 — MongoDB Atlas та Compass

Виконується вручну в браузері та Compass:

1. `cloud.mongodb.com` → безкоштовний кластер **M0**.
2. **Network Access** → `0.0.0.0/0` (для розробки).
3. **Database Access** → користувач з паролем.
4. *Connect → Drivers* → рядок `mongodb+srv://...`, у кінці дописати назву
   бази: `.../boardgames`.
5. MongoDB Compass → підключитися цим рядком → створити базу `boardgames`
   і колекцію `games` → додати кілька документів вручну, наприклад:

```json
{ "title": "Carcassonne", "minPlayers": 2, "maxPlayers": 5,
  "playTimeMinutes": 45, "difficulty": "easy" }
```

6. `.env` з реальним рядком підключення (у `.gitignore`), `.env.example` — шаблон.

## Завдання 2 — Mongoose та server.ts

`src/config/database.ts`:

- `connectDB()` читає `MONGODB_URI` зі змінних середовища і кидає помилку,
  якщо змінної немає;
- на об'єкті з'єднання зареєстровані обробники подій `error` і `disconnected`;
- `disconnectDB()` коректно закриває з'єднання.

`src/server.ts`:

1. `import 'dotenv/config'` — першим рядком;
2. `await connectDB()` — **до** `app.listen()`, тож сервер не приймає запити
   без бази;
3. при помилці підключення — `process.exit(1)`;
4. **graceful shutdown**: на `SIGTERM` (і `SIGINT`) сервер припиняє приймати
   з'єднання, закриває підключення до MongoDB і завершується з кодом 0.

## Завдання 3 — Mongoose-схема та модель

Інтерфейс `IGame` описує поля документа (без `_id`), схема будується на його
основі з `timestamps: true`.

| Поле | Тип | Обмеження в схемі |
|---|---|---|
| `title` | String | `required`, `trim`, 1–100 символів, **унікальний індекс** |
| `description` | String | `trim`, до 500 символів |
| `minPlayers` | Number | `required`, 1–20 |
| `maxPlayers` | Number | `required`, 1–20, кастомний валідатор |
| `playTimeMinutes` | Number | `required`, 5–600 |
| `difficulty` | String | `required`, `enum`, **default** `medium` |

- **Кастомний валідатор:** `maxPlayers ≥ minPlayers` — діапазон гравців не може
  бути суперечливим, повідомлення «maxPlayers не може бути меншим за minPlayers».
- **Віртуальна властивість:** `playersRange` — `«3–4»`, або просто `«4»`, якщо
  межі збігаються. У базі не зберігається, але потрапляє у JSON
  (`toJSON: { virtuals: true }`).
- `toJSON` прибирає `_id` та `__v`, тож назовні, як і в лаб. 3, віддається `id`.
- Zod-схеми **не змінювались**: Zod валідує HTTP-запити, Mongoose відповідає за
  цілісність даних у базі.
- Індекси: унікальний `title`, а також `difficulty` і `playTimeMinutes` — під
  фільтрацію та маршрут `/quick`.

## Завдання 4 — Сховище на Mongoose

| Операція | Реалізація |
|---|---|
| список | `find(filter).sort().skip().limit()` **паралельно** з `countDocuments(filter)` через `Promise.all` |
| швидкі ігри | `find({ playTimeMinutes: { $lte: 30 } }).sort({ playTimeMinutes: 1 })` |
| за id | `findById` |
| створення | `create` — `_id` генерує MongoDB, ручна генерація більше не потрібна |
| оновлення | `findById` → `set(patch)` → `save()` |
| видалення | `findByIdAndDelete` |

Оновлення зроблено через `save()`, а не `findByIdAndUpdate`: при оновленні
запитом валідатори не бачать документ цілком, тому перевірка
`maxPlayers ≥ minPlayers` не мала б доступу до поля, якого немає в тілі PATCH.
`save()` запускає валідатори схеми, повертає оновлений документ і оновлює
`updatedAt`. Функцію `resetGames()` з лаб. 3 видалено — в тестах колекції
очищаються через модель.

## Завдання 5 — Обробка помилок MongoDB

| Помилка | Статус | Відповідь |
|---|---|---|
| `ZodError` | 400 | `{ error: 'Validation failed', issues: [...] }` |
| `CastError` (невалідний ObjectId) | 400 | `{ error: 'Invalid value for field _id', value: '...' }` |
| `mongoose.Error.ValidationError` | 400 | `{ error: 'Document validation failed', issues: [...] }` |
| duplicate key (`MongoServerError` 11000) | 409 | `{ error: '...', fields: { title: 'Catan' } }` |
| невалідний JSON у тілі запиту (помилка `express.json()`) | 400 | `{ error: 'Invalid JSON body' }` |
| `AppError` / `NotFoundError` | власний статус | `{ error: '...' }` |
| решта | 500 | `{ error: 'Internal server error' }` |

Запит із валідним, але неіснуючим `ObjectId` дає **404**, а запит із невалідним
форматом ID — **400** (перевірено тестами).

## Завдання 6 — Фільтрація, сортування, пагінація

```
GET /api/games?difficulty=easy&players=4&search=cat&sort=-createdAt&page=1&limit=10
```

- **Фільтри** (з лаб. 3, перероблені на умови запиту Mongoose):
  - `difficulty` — рівність;
  - `players` — `minPlayers: { $lte: players }` і `maxPlayers: { $gte: players }`;
  - `search` — `$regex` без урахування регістру, спецсимволи екрануються, щоб
    рядок не став шаблоном.
- **Сортування:** `?sort=title|playTimeMinutes|createdAt`, префікс `-` — за
  спаданням. Поле поза списком дозволених дає 400. За замовчуванням `-createdAt`.
- **Пагінація:** `page` (за замовчуванням 1), `limit` (за замовчуванням 10,
  максимум 100). Кількість документів і сама сторінка читаються паралельно.

Формат відповіді `GET /api/games` змінився з плоского масиву на об'єкт:

```json
{
  "data": [ { "id": "...", "title": "UNO", "playersRange": "2–10", ... } ],
  "pagination": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

Доменний маршрут `GET /api/games/quick` збережено (віддає плоский масив).

## Завдання 7 — Тестування з mongodb-memory-server

`tests/setup.ts` піднімає MongoDB у пам'яті (`startTestDB`), чекає побудови
індексів, очищає колекції між тестами (`clearTestDB`) і зупиняє сервер БД
(`stopTestDB`). У тестових файлах — `beforeAll` / `afterEach` / `afterAll`.

| Файл | Тестів | Що перевіряється |
|---|---|---|
| `game.model.test.ts` | 25 | timestamps, `trim`, дефолт `difficulty`, `required`, межі, кастомний валідатор, віртуальне поле (у тому числі що його немає в базі), `toJSON`, унікальний індекс |
| `game.test.ts` | 40 | усі маршрути, фільтри та їх комбінації, сортування, пагінація, 400 для невалідного ObjectId і невалідного JSON у тілі запиту, 404 для неіснуючого, 409 на дублікат при створенні та оновленні, 500 на неочікувану помилку |
| `database.test.ts` | 3 | відсутній `MONGODB_URI`, читання змінної середовища, обробники подій |

```
Test Suites: 3 passed, 3 total
Tests:       68 passed, 68 total

File              | % Stmts | % Branch | % Funcs | % Lines |
All files         |     100 |     100 |     100 |     100 |
```

У лаб. 3 було 24 тести — фінальна кількість не менша.

## Примітка про версію Mongoose

Використано **Mongoose 8**. У Mongoose 9 (драйвер mongodb 7) підключення
всередині Jest падає з помилкою
`Missing required sub-document 'driver' in the client metadata document`,
тому для тестів узято попередню стабільну мажорну версію.
