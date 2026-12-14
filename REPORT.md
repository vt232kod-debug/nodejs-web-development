# Звіт — Лабораторна робота №5

**Тема:** Docker: контейнеризація REST API

Застосунок з лаб. 4 (каталог настільних ігор) запущено в контейнері та
оркестровано разом із MongoDB у стенді «Комора».

## Нові файли

```
lab5/
├── Dockerfile              # multi-stage: builder → production
├── .dockerignore           # що не потрапляє в контекст збірки
├── compose.yaml            # стенд «Комора»: app + mongo, healthcheck, volume
├── src/routes/health.ts    # GET /health
└── tests/health.test.ts    # 3 тести ендпоінта
```

## Завдання 1 — Перевірка Docker

```bash
docker --version          # Docker version 29.8.1
docker compose version    # Docker Compose
docker run hello-world    # «Hello from Docker!»
```

## Завдання 2 — Dockerfile та .dockerignore

**Multi-stage збірка:**

| Стадія | Що відбувається |
|---|---|
| `builder` (`node:24`) | `COPY package*.json` → `npm ci` (усі залежності) → `COPY tsconfig.json`, `src` → `npm run build` |
| `production` (`node:24`) | `LABEL` з метаданими образу, `NODE_ENV=production`, `npm ci --omit=dev`, `COPY --from=builder /app/dist`, `EXPOSE 3000`, `USER node`, `CMD ["node", "dist/server.js"]` |

Порядок інструкцій оптимальний для кешування шарів: спочатку копіюються лише
файли з описом залежностей («якірний» шар, змінюється найрідше), потім
встановлюються залежності, і лише після цього копіюється код. Тому зміна
`src/` перезбирає тільки останні шари.

У production-образі немає TypeScript, Jest і типів — лише
production-залежності та скомпільований `dist/`. Процес виконується від
непривілейованого користувача `node`, який уже є в офіційному образі
(перевірено: `docker compose exec app whoami` → `node`).

**.dockerignore** виключає `node_modules`, `dist`, `coverage`, `.git`, файли
редакторів, секрети (`.env*`, крім `.env.example`), файли Docker, теки тестів
і `jest.config.js`.

```bash
docker build -t komora-api .                       # образ зібрано
docker run -p 3000:3000 --env-file .env komora-api # з MongoDB Atlas з лаб. 4

docker ps                 # запущені контейнери
docker logs <id>          # логи
docker stop <id>          # зупинити (SIGTERM → graceful shutdown з лаб. 4)
docker rm <id>            # видалити зупинений контейнер
```

## Завдання 3 — Docker Compose

Стенд «Комора» (`compose.yaml`):

- **mongo** — образ `mongo:8`, змінні `MONGO_INITDB_ROOT_USERNAME`,
  `MONGO_INITDB_ROOT_PASSWORD`, `MONGO_INITDB_DATABASE=boardgames`, named
  volume `mongo-data:/data/db`;
- **app** — `build: .`, порт `3000:3000`, змінні `NODE_ENV`, `PORT`,
  `MONGODB_URI` (хост `mongo` — це ім'я сервісу у мережі compose,
  `authSource=admin`, бо користувач створений у базі `admin`).

Облікові дані mongo беруться з `.env` (`MONGO_ROOT_USERNAME`,
`MONGO_ROOT_PASSWORD`), для навчального стенду передбачені значення за
замовчуванням.

```bash
docker compose up --build
docker compose ps
docker compose logs -f app
docker compose down        # контейнери видаляються, volume лишається
docker compose down -v     # разом з volume (дані БД буде втрачено)
```

**Перевірка CRUD у контейнері:**

```
POST   /api/games              → 201, id = 6b0bf26f674e36eba5a51022
PATCH  /api/games/<id>         → 200, playTimeMinutes: 50
GET    /api/games?difficulty=easy&sort=title → 200, { data, pagination }
GET    /api/games/quick        → 200, []
GET    /api/games/abc          → 400 { "error": "Invalid value for field _id" }
```

**Збереження даних:** після `docker compose down` і повторного
`docker compose up` запис із попереднього запуску залишився доступним за своїм
`id` — named volume `mongo-data` переживає перестворення контейнерів.

## Завдання 4 — Healthcheck

Ендпоінт `GET /health` (`src/routes/health.ts`) зареєстрований у `app.ts`
**першим**, до `cors()`, `express.json()` та маршрутів, тож працює безумовно.
Стан визначається через `mongoose.connection.readyState`: лише `connected`
дає 200.

```json
200 {"status":"ok","database":"connected","version":"1.0.0","uptime":15}
503 {"status":"unavailable","database":"disconnected","version":"1.0.0","uptime":14}
```

Версія читається з `package.json`, тож у відповіді видно, яка саме збірка
застосунку відповідає.

**Healthcheck у compose.yaml:**

- `mongo` — вбудований ping: `mongosh --quiet --eval "db.adminCommand('ping').ok"`;
- `app` — `node -e "fetch('http://127.0.0.1:3000/health')..."`: в образі `node`
  уже є Node.js, тому окремий `curl` у контейнер ставити не потрібно;
- `app.depends_on.mongo.condition: service_healthy` — застосунок стартує лише
  після того, як база стала здоровою.

Результат:

```
$ docker compose ps
SERVICE   STATUS
app       Up 6 seconds (healthy)
mongo     Up 11 seconds (healthy)
```

Додатково перевірено:

- після `docker compose stop mongo` ендпоінт віддає **503**;
- `docker compose stop app` → у логах
  `Отримано SIGTERM, завершення роботи...` і
  `HTTP-сервер і з'єднання з MongoDB закрито`, тобто graceful shutdown з лаб. 4
  працює і в контейнері.

## Тести

```
Test Suites: 4 passed, 4 total
Tests:       71 passed, 71 total   (68 з лаб. 4 + 3 для /health)
All files    |     100 |     100 |     100 |     100 |
```

## Перевірка в CI (GitHub Actions)

`.github/workflows/ci.yml` на кожен пуш збирає проєкт, запускає тести і
розгортає весь стенд у Docker на раннері GitHub. Задача «Docker-образ і
compose» виконує `docker compose up -d --build --wait` (чекає, доки обидва
контейнери стануть `healthy`), потім надсилає запити до застосунку і зупиняє
стенд із видаленням volume.

Вивід із запуску [49372080745](https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49372080745):

```
Volume nodejs-web-development_mongo-data Created
Container nodejs-web-development-mongo-1 Healthy
Container nodejs-web-development-app-1 Healthy

$ curl -fsS http://127.0.0.1:3000/health
{"status":"ok","database":"connected","version":"1.0.0","uptime":6}

$ curl -fsS -X POST http://127.0.0.1:3000/api/games -H "Content-Type: application/json" -d '{"title":"Carcassonne", ...}'
{"title":"Carcassonne","minPlayers":2,"maxPlayers":5,"playTimeMinutes":45,"difficulty":"easy", ... ,"id":"6b2042bdb5b5031f26249552"}

$ curl -fsS http://127.0.0.1:3000/api/games
{"data":[{"title":"Carcassonne", ... }],"pagination":{"page":1,"limit":10,"total":1,"totalPages":1}}
```
