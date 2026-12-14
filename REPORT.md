# Звіт — Лабораторна робота №6

**Тема:** CI/CD: GitLab CI та деплой на Clever Cloud

Застосунок з лаб. 5 (стенд «Комора», каталог настільних ігор) розгорнуто на
Clever Cloud, а кожен пуш перевіряється конвеєром CI, який після зелених
перевірок сам деплоїть нову версію.

Репозиторій лабораторних розміщено на GitHub, тому конвеєр фактично працює в
**GitHub Actions** (`.github/workflows/ci.yml`). Варіант конвеєра для
GitLab (`.gitlab-ci.yml`: build, test, deploy) теж лежить у репозиторії.

**Посилання для перевірки:**

| Що | Де |
|---|---|
| Застосунок | https://kaminskyi-vt232-api.cleverapps.io/health |
| Зелений конвеєр з автодеплоєм (коміт `6be4a42`) | https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49386590918 |
| Червоний конвеєр, деплой заблоковано (коміт `879a780`) | https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49387681272 |
| Повернення в зелений (коміт `f5f3732`) | https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49387847604 |
| Усі запуски гілки `lab6` | https://github.com/vt232kod-debug/nodejs-web-development/actions?query=branch%3Alab6 |

## Нові файли

```
lab6/
├── .github/workflows/ci.yml  # конвеєр build → test → docker → deploy (GitHub Actions)
├── .gitlab-ci.yml            # варіант конвеєра для GitLab CI (build → test → deploy)
├── .clever.json              # створений `clever link`, прив'язка до застосунку
├── jest.config.js            # + coverageThreshold (поріг покриття)
├── src/routes/health.ts      # /health тепер віддає name, version, instance
└── src/server.ts             # listen(PORT, '0.0.0.0')
```

## Завдання 1 — Ручний деплой на Clever Cloud

Що зроблено (консоль `console.clever-cloud.com` і CLI `clever-tools`):

1. Реєстрація, підтвердження пошти, картку не додано.
2. **Create → Application → Create a brand new app → Docker**, застосунок
   `boardgames-api`. Масштабування: 1 інстанс, автомасштабування вимкнене.
   Add-on не додавався: MongoDB лишається в Atlas з лаб. 4.
3. CLI і прив'язка репозиторію (`.clever.json` закомічено):

```bash
npm i -g clever-tools
clever login
clever link app_c1d15436-4889-4044-a1d6-fb13916d66ec
git add .clever.json && git commit -m "Прив'язка до застосунку Clever Cloud"
```

4. Змінні середовища (задано у вкладці **Environment variables**; через CLI це
те саме, що команди нижче) і перший деплой:

```bash
clever env set MONGODB_URI "mongodb+srv://vt232kod_db_user:<пароль>@cluster0.jpnzgg1.mongodb.net/boardgames?retryWrites=true&w=majority&appName=Cluster0"
clever env set NODE_ENV production
clever env set CC_HEALTH_CHECK_PATH /health
clever deploy        # перший деплой (у clever activity — рядок 19:55, джерело Git)
clever restart       # повторний запуск після зміни змінних
```

Результат (пароль у звіті замасковано):

```
$ clever env
CC_HEALTH_CHECK_PATH="/health"
MONGODB_URI="mongodb+srv://vt232kod_db_user:***@cluster0.jpnzgg1.mongodb.net/boardgames?retryWrites=true&w=majority&appName=Cluster0"
NODE_ENV="production"
```

`PORT` вручну не задається: платформа сама передає в контейнер `PORT=8080`.
У MongoDB Atlas у **Network Access** додано `0.0.0.0/0` (постійний запис), бо
IP-адреси інстансів Clever Cloud динамічні.

5. Домен:

```
$ clever domain add kaminskyi-vt232-api.cleverapps.io
$ clever domain
  app-c1d15436-4889-4044-a1d6-fb13916d66ec.cleverapps.io/
  kaminskyi-vt232-api.cleverapps.io/
```

6. Стан застосунку і перевірка запитами (знімок о 20:40, тобто до перевірки
червоного конвеєра; кожен наступний деплой запускає новий інстанс, тому
значення `Commit` і `instance` змінюються):

```
$ clever status
boardgames-api: running (1*XS,  Commit: 6be4a42f9e7fb4e2056fcbe6e12b7e4a29a43cd9)
Type: Docker
Executed as: REGULAR

Scalability:
  Auto scalability: disabled
  Scalers: 1
  Sizes: XS
  Dedicated build: disabled

$ clever applications list
APPLICATION ID                            NAME            TYPE    ZONE  LOCAL ALIAS
app_c1d15436-4889-4044-a1d6-fb13916d66ec  boardgames-api  docker  par   boardgames-api
```

```
$ curl -i https://kaminskyi-vt232-api.cleverapps.io/health
HTTP/2 200
{"status":"ok","name":"lab6-cicd-api","version":"1.0.0","instance":"5894adbe-ab19-402a-b34c-9e62ca99ae36","database":"connected","uptime":49}

$ curl -i -X POST https://kaminskyi-vt232-api.cleverapps.io/api/games \
    -H "Content-Type: application/json" \
    -d '{"title":"Carcassonne","minPlayers":2,"maxPlayers":5,"playTimeMinutes":45,"difficulty":"easy"}'
HTTP/2 201
{"title":"Carcassonne","minPlayers":2,"maxPlayers":5,"playTimeMinutes":45,"difficulty":"easy","createdAt":"2026-12-14T20:40:38.586Z","updatedAt":"2026-12-14T20:40:38.586Z","playersRange":"2–5","id":"6b20544644d8cf033cc9eb2e"}

$ curl https://kaminskyi-vt232-api.cleverapps.io/api/games
{"data":[{"title":"Carcassonne", ... ,"id":"6b20544644d8cf033cc9eb2e"}],"pagination":{"page":1,"limit":10,"total":1,"totalPages":1}}

$ curl -i -X POST https://kaminskyi-vt232-api.cleverapps.io/api/games \
    -H "Content-Type: application/json" -d '{"title":'
HTTP/2 400
{"error":"Invalid JSON body"}
```

Лог першого успішного деплою (ручний `clever restart` після виправлення
`MONGODB_URI`):

```
Checking public port (8080) is listening as expected
Executing docker run -p 8080:8080 -p 4040:4040 clever
MongoDB підключено: ac-rshdquf-shard-00-02.jpnzgg1.mongodb.net/boardgames
Сервер запущено на http://0.0.0.0:8080
Response from GET /health is 200 (within expected range 200...300)
Successfully deployed in 2 minutes and 46 seconds
```

### Порт і адреса

`src/server.ts` слухає `process.env.PORT` і адресу `0.0.0.0`:

```ts
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const HOST = '0.0.0.0';
const server = app.listen(PORT, HOST, () => { ... });
```

Платформа передає у контейнер `PORT=8080` (у лозі вище сервер запустився саме
на 8080). Якби сервер слухав `localhost`, зворотний проксі Clever Cloud до нього
не дістався б. `EXPOSE 3000` у Dockerfile — лише метадані образу (локальний
стенд із лаб. 5 працює на 3000) і на маршрутизацію в Clever Cloud не впливає.

## Завдання 2 — Конвеєр build + test

`.github/workflows/ci.yml` запускається на кожен пуш і pull request. Задачі
пов'язані через `needs`, тому кожна наступна стартує лише після успіху
попередньої:

| Задача | Що робить |
|---|---|
| `build` (Збірка) | `npm ci` → `npm run build` (компіляція TypeScript) |
| `test` (Тести та покриття) | `npm run test:ci` (`jest --ci --coverage`); таблиця покриття виводиться в підсумок запуску, звіт `coverage/` зберігається як артефакт на 14 днів |
| `docker` (Docker-образ і compose) | `docker compose up -d --build --wait --wait-timeout 180`, перевірка `/health`, POST і GET `/api/games` на зібраному стенді, `docker compose down -v` |
| `deploy` (Деплой на Clever Cloud) | див. завдання 3 |

**Кешування:** `actions/setup-node` з `cache: npm` кешує завантажені npm-пакети
за `package-lock.json`. Окремим кешем (`actions/cache`) збережено бінарник
`mongod` для `mongodb-memory-server`, щоб не завантажувати його в кожному
запуску.

**Поріг покриття.** У `jest.config.js`:

```js
coverageThreshold: {
  global: { statements: 95, branches: 90, functions: 95, lines: 95 },
}
```

Якщо покриття опуститься нижче порогу, Jest завершиться з помилкою і задача
`test` стане червоною.

**Перевірка «червоного» конвеєра** — на реальному раннері. Закомічено файл із
навмисною помилкою типів (коміт `879a780`):

```ts
const broken: number = 'not a number';
```

Результат запуску [49387681272](https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49387681272):

```
Збірка                    failure
Тести та покриття         skipped
Docker-образ і compose    skipped
Деплой на Clever Cloud    skipped

> lab6-cicd-api@1.0.0 build
> tsc
src/ci-red-check.ts(2,7): error TS2322: Type 'string' is not assignable to type 'number'.
Process completed with exit code 2.
```

Деплой не запустився, на продакшні лишилася попередня робоча версія. Після
видалення файлу (коміт `f5f3732`) конвеєр знову зелений і сам задеплоїв
виправлену версію (запуск [49387847604](https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49387847604)):

```
Збірка                    success
Тести та покриття         success
Docker-образ і compose    success
Деплой на Clever Cloud    success

Deploying commit ID f5f3732be6f46798d2a116fde353d85716c6e603
Response from GET /health is 200 (within expected range 200...300)
Successfully deployed in 1 minute and 2 seconds
```

Нормальний прогін тестів:

```
Test Suites: 4 passed, 4 total
Tests:       71 passed, 71 total
All files    |     100 |     100 |     100 |     100 |
```

**Варіант для GitLab.** `.gitlab-ci.yml` містить етапи `build`, `test` (з
регуляркою `coverage` для відсотка покриття) і `deploy` (з гілки `main`, образ
`clevercloud/clever-tools`), кеш `node_modules/` і `.npm/` за
`package-lock.json`, `retry` при збої раннера та `auto_cancel` попереднього
конвеєра при новому коміті. Окремої задачі з Docker-стендом і перевірки
`/health` після деплою в ньому немає: вони є лише в конвеєрі GitHub Actions.

## Завдання 3 — Автоматичний деплой

1. Значення **CLEVER_TOKEN** і **CLEVER_SECRET** взято з профілю, який створив
   `clever login` (`~/.config/clever-cloud/clever-tools.json`).
2. GitHub → **Settings → Secrets and variables → Actions → New repository
   secret** → додано `CLEVER_TOKEN` і `CLEVER_SECRET`. У логах Actions вони
   показуються як `***`.
3. Задача `deploy` (скорочено, без назв кроків):

```yaml
deploy:
  name: Деплой на Clever Cloud
  needs: docker
  if: github.event_name == 'push' && github.ref == 'refs/heads/lab6'
  runs-on: ubuntu-latest
  environment:
    name: production
    url: https://kaminskyi-vt232-api.cleverapps.io/health
  steps:
    - uses: actions/checkout@v7
      with:
        fetch-depth: 0
    - uses: actions/setup-node@v7
      with:
        node-version: 24
    - run: npm install -g clever-tools
    - name: clever deploy
      env:
        CLEVER_TOKEN: ${{ secrets.CLEVER_TOKEN }}
        CLEVER_SECRET: ${{ secrets.CLEVER_SECRET }}
      run: clever deploy
    - run: curl -fsS https://kaminskyi-vt232-api.cleverapps.io/health
```

- `needs: docker` — деплой стартує лише після зелених `build`, `test` і
  `docker`;
- умова `if` обмежує деплой пушами в гілку `lab6` (у цьому репозиторії кожна
  лабораторна в окремій гілці, для лаб. 6 вона виконує роль `main`);
- `fetch-depth: 0` — повна історія git, бо `clever deploy` пушить у
  git-репозиторій платформи, а shallow clone для цього не підходить;
- останній крок перевіряє продакшн `/health` уже після деплою.

Лог задачі в запуску [49386590918](https://github.com/vt232kod-debug/nodejs-web-development/actions/runs/49386590918):

```
🚀 Deploying boardgames-api
   Deployed commit f4a847bcf8ae27f4ad4d5893a39a5bf67acb16e3
   Local commit    6be4a42f9e7fb4e2056fcbe6e12b7e4a29a43cd9 (refs/heads/lab6) [will be deployed]
   ✓ Code pushed to Clever Cloud (1.0s)
   ✓ Deployment started (deployment_4bf27dc1-92dd-4db7-b2da-0d65bf4c89aa)
Deploying commit ID 6be4a42f9e7fb4e2056fcbe6e12b7e4a29a43cd9
MongoDB підключено: ac-rshdquf-shard-00-00.jpnzgg1.mongodb.net/boardgames
Сервер запущено на http://0.0.0.0:8080
Response from GET /health is 200 (within expected range 200...300)
Successfully deployed in 2 minutes and 22 seconds

$ curl -fsS https://kaminskyi-vt232-api.cleverapps.io/health
{"status":"ok","name":"lab6-cicd-api","version":"1.0.0","instance":"5894adbe-ab19-402a-b34c-9e62ca99ae36","database":"connected","uptime":5}
```

Історія деплоїв (знімок о 20:40): commit id останнього деплою збігається з
комітом `6be4a42`, який щойно запушено в `lab6`:

```
$ clever activity
2026-12-14T19:55:07+00:00  deployment_3c87a7c6-...  FAIL  DEPLOY  f4a847bc  Git
2026-12-14T20:03:53+00:00  deployment_8f4f2328-...  FAIL  DEPLOY  f4a847bc  Clever Tools
2026-12-14T20:25:05+00:00  deployment_419a6f7c-...  OK    DEPLOY  f4a847bc  Clever Tools
2026-12-14T20:37:20+00:00  deployment_4bf27dc1-...  OK    DEPLOY  6be4a42f  Git
```

Останній рядок — деплой із GitHub Actions (`clever deploy` пушить код через
git, тому джерело `Git`). Так само після кожного наступного зеленого конвеєра
деплоїться його коміт, наприклад `f5f3732` (див. завдання 2).

**Секрети:** `CLEVER_TOKEN` і `CLEVER_SECRET` — лише в секретах GitHub
(замасковані в логах), `MONGODB_URI` — лише у змінних середовища Clever Cloud.
У репозиторії їх немає: `.env` є в `.gitignore` і в `.dockerignore`, у
репозиторій потрапляє тільки шаблон `.env.example` без паролів.

## Завдання 4 — Healthcheck і безперебійне розгортання

`GET /health` (з лаб. 5) тепер віддає назву, версію та інстанс:

```json
200 {"status":"ok","name":"lab6-cicd-api","version":"1.0.0",
     "instance":"5894adbe-ab19-402a-b34c-9e62ca99ae36","database":"connected","uptime":49}
503 {"status":"unavailable", ... ,"database":"disconnected", ...}
```

`instance` читається зі змінної `INSTANCE_ID`, яку передає платформа (локально
показується `local`), тож у відповіді видно, який саме інстанс відповів. Кожен деплой запускає
новий інстанс: після ручного restart це був `d875585f-...`, після деплою
`6be4a42` з CI — `5894adbe-...`, після деплою `f5f3732` — `2a846505-...`. Статус 200
повертається лише за `mongoose.connection.readyState === connected`.

Налаштування на боці платформи:

```
$ clever env | grep HEALTH
CC_HEALTH_CHECK_PATH="/health"

$ clever config get zero-downtime
true
```

Під час деплою платформа чекає, доки нова версія відповість 200 на `/health`
(рядок `Response from GET /health is 200` у лозі), і лише тоді перемикає на
неї трафік. Перші два рядки `clever activity` показують протилежний випадок:
тоді в `MONGODB_URI` був неправильний пароль (у логах застосунку
`MongoServerError: bad auth : authentication failed`). `src/server.ts` спершу
підключається до бази і лише потім викликає `listen`, тому процес завершувався
ще до `listen`, порт 8080 не відкривався, і платформа позначила деплой як
`FAIL`, не перемкнувши на нього трафік.

## Тести

```
Test Suites: 4 passed, 4 total
Tests:       71 passed, 71 total
All files    |     100 |     100 |     100 |     100 |
```

Фактичне покриття 100% проти мінімальних порогів 90–95%.
