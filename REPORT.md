# Звіт — Лабораторна робота №6

**Тема:** CI/CD: GitLab CI та деплой на Clever Cloud

Застосунок з лаб. 5 (стенд «Комора», каталог настільних ігор) розгортається на
Clever Cloud, а кожен пуш перевіряється конвеєром GitLab CI.

## Нові файли

```
lab6/
├── .gitlab-ci.yml          # конвеєр build → test → deploy
├── .clever.json            # створює `clever link` (див. завдання 1)
├── jest.config.js          # + coverageThreshold (порог покриття)
├── src/routes/health.ts    # /health тепер віддає name, version, instance
└── src/server.ts           # listen(PORT, '0.0.0.0')
```

## Завдання 1 — Ручний деплой на Clever Cloud

Кроки в консолі (виконуються вручну, потрібен власний акаунт):

1. `console.clever-cloud.com` → реєстрація через пошту або GitHub, підтвердити
   пошту. Картку не додавати. **Personal space → Coupons & credits** → €20.
2. **Create → Application → Create a brand new app → Docker**.
   На кроці *Scalability* → **EDIT** → розмір **nano**, 1 інстанс,
   автомасштабування вимкнене. Зона — **Warsaw**.
   На екрані додатків — **I DON'T NEED ANY ADD-ONS** (MongoDB лишається в Atlas
   з лаб. 4).
3. Встановити CLI та прив'язати репозиторій:

```bash
npm i -g clever-tools      # або brew install CleverCloud/tools/clever-tools
clever login
clever link <app_id>       # app_id — у вкладці Information
git add .clever.json && git commit -m "Прив'язка до застосунку Clever Cloud"
```

4. Змінні середовища:

```bash
clever env set MONGODB_URI "mongodb+srv://<user>:<password>@<cluster>.mongodb.net/boardgames"
clever env set NODE_ENV production
clever env set PORT 8080
```

5. **Domain names** → додати домен `<прізвище>-<група>-api.cleverapps.io`
   (HTTPS-сертифікат платформа випускає сама).
6. Деплой і перевірка:

```bash
git commit -am "..."   # деплоїться останній коміт, незакомічені зміни не їдуть
clever deploy

curl https://<прізвище>-<група>-api.cleverapps.io/health
curl https://<прізвище>-<група>-api.cleverapps.io/api/games
curl -X POST https://<прізвище>-<група>-api.cleverapps.io/api/games \
  -H "Content-Type: application/json" \
  -d '{"title":"Carcassonne","minPlayers":2,"maxPlayers":5,"playTimeMinutes":45,"difficulty":"easy"}'

clever status      # стан застосунку та інстансів
clever logs        # логи
clever activity    # історія деплоїв (commit id кожного)
```

> У MongoDB Atlas у **Network Access** має бути `0.0.0.0/0`: IP-адреси
> інстансів Clever Cloud динамічні.

### Порт і адреса

`src/server.ts` слухає `process.env.PORT` і адресу `0.0.0.0`:

```ts
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
const HOST = '0.0.0.0';
const server = app.listen(PORT, HOST, () => { ... });
```

Платформа передає у контейнер `PORT=8080`. Якби сервер слухав `localhost`,
зворотний проксі Clever Cloud до нього не дістався б. `EXPOSE 3000` у
Dockerfile — лише метадані образу (локальний стенд із лаб. 5 працює на 3000) і
на маршрутизацію в Clever Cloud не впливає.

## Завдання 2 — Конвеєр build + test

`.gitlab-ci.yml`, базовий образ `node:24`:

| Задача | Що робить |
|---|---|
| `build` | `npm ci --prefer-offline --no-audit` → `npm run build` (компіляція TypeScript); `dist/` зберігається як артефакт на 1 день |
| `test` | `npm ci` → `npm run test:ci` (`jest --ci --coverage`); відсоток покриття GitLab бере регуляркою з ключа `coverage`, звіт `coverage/` лежить в артефактах |

**Кешування:** `node_modules/` і `.npm/` з ключем за `package-lock.json`
(`build` пише кеш, `test` лише читає — `policy: pull`). Окремим кешем
збережено бінарник `mongod` для `mongodb-memory-server`, щоб не завантажувати
його в кожному конвеєрі.

Додатково: `retry: when: runner_system_failure` (перезапуск при збої раннера,
а не коду) та `workflow: auto_cancel: on_new_commit: interruptible` (новий
коміт у гілку скасовує попередній конвеєр).

**Порог покриття.** У `jest.config.js`:

```js
coverageThreshold: {
  global: { statements: 95, branches: 90, functions: 95, lines: 95 },
}
```

**Перевірка «червоного» конвеєра** (прогнано локально в контейнері `node:24`,
тобто в тому ж середовищі, що й на раннері):

```
--- навмисна помилка типів (const broken: number = 'not a number')
build job: FAILED (очікувано)
--- непокритий тестами код
test job: FAILED (очікувано)
Jest: "global" coverage threshold for statements (95%) not met: 65.81%
--- після відкату змін
build job: OK
```

Нормальний прогін обох задач:

```
BUILD JOB: OK
All files | 100 | 100 | 100 | 100 |
Tests:    70 passed, 70 total
```

## Завдання 3 — Автоматичний деплой

1. `clever login` відкриває сторінку зі значеннями **CLEVER_TOKEN** і
   **CLEVER_SECRET** (діють 1 рік, дають доступ до всього акаунта).
2. GitLab → **Settings → CI/CD → Variables** → додати обидві змінні з
   увімкненими **Protected** і **Masked**.
3. Задача `deploy`:

```yaml
deploy:
  stage: deploy
  image:
    name: clevercloud/clever-tools
    entrypoint: [""]
  variables:
    GIT_DEPTH: 0
  script:
    - clever deploy
  rules:
    - if: $CI_COMMIT_BRANCH == "main"
```

- офіційний образ із передвстановленим `clever-tools`
  (`entrypoint: [""]` — щоб GitLab міг виконати власний `script`);
- `GIT_DEPTH: 0` — повна історія git, бо `clever deploy` пушить у git-репозиторій
  платформи, а типовий для CI shallow clone для цього не підходить;
- `rules` обмежує задачу гілкою `main`;
- стадія `deploy` іде після `test`, тому падіння `build` чи `test` блокує деплой.

Після деплою commit id у вкладці **Activity** (або у `clever activity`)
збігається з останнім комітом у `main`.

**Секрети:** `CLEVER_TOKEN` і `CLEVER_SECRET` — лише у Variables GitLab
(замасковані в логах), `MONGODB_URI` — лише у змінних середовища Clever Cloud.
У репозиторії їх немає: `.env` є в `.gitignore` і в `.dockerignore`, у
репозиторій потрапляє тільки шаблон `.env.example` без паролів.

> Змінна з увімкненим **Protected** доступна лише на захищених гілках. `main`
> захищена за замовчуванням; якщо основна гілка називається `master`, умову в
> `rules` треба змінити на `"master"`.

## Завдання 4 — Healthcheck і безперебійне розгортання

`GET /health` (з лаб. 5) тепер віддає назву, версію та інстанс:

```json
200 {"status":"ok","name":"lab6-cicd-api","version":"1.0.0",
     "instance":"<INSTANCE_ID>","database":"connected","uptime":15}
503 {"status":"unavailable", ... ,"database":"disconnected", ...}
```

`instance` читається зі змінної `INSTANCE_ID`, яку передає платформа (локально
показується `local`), тож у відповіді видно, який саме інстанс відповів.
Статус 200 повертається лише за `mongoose.connection.readyState === connected`.

Налаштування на боці платформи:

```bash
clever env set CC_HEALTH_CHECK_PATH /health
clever restart        # або новий деплой
```

У вкладці **Information** має бути увімкнене **Zero downtime deployment**: під
час деплою стара версія обслуговує запити, доки нова не пройде перевірку. У
логах деплою з'являється рядок `Response from GET /health is 200`, після якого
нова версія починає приймати трафік. Якщо `/health` не відповідає 200
(наприклад, неправильний `MONGODB_URI` або IP не додано в Atlas), трафік
залишається на попередній версії.

## Тести

```
Test Suites: 4 passed, 4 total
Tests:       70 passed, 70 total
All files    |     100 |     100 |     100 |     100 |
```

Конвеєр із лаб. 6 зеленіший за порог: фактичне покриття 100% проти
мінімальних 95%.
