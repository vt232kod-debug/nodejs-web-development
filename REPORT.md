# Звіт — Лабораторна робота №7

**Тема:** Автентифікація та авторизація

API стенда «Комора» (каталог настільних ігор) з лаб. 6 розширено реєстрацією
користувачів, входом з JWT-токенами у httpOnly cookies та захистом CRUD-маршрутів
з перевіркою власника запису. Конвеєр GitLab CI і деплой на Clever Cloud з лаб. 6
залишилися без змін.

## Нові та змінені файли

```
lab7/
├── src/
│   ├── models/user.model.ts        # модель User, pre-save hook з bcryptjs
│   ├── models/game.model.ts        # + поле ownerId (ref: 'User')
│   ├── schemas/auth.schema.ts      # Zod: реєстрація та логін
│   ├── services/token.service.ts   # видача, перевірка й очищення JWT-cookies
│   ├── middleware/requireAuth.ts   # перевірка access-токена, req.userId
│   ├── middleware/errors.ts        # + UnauthorizedError, ForbiddenError, ConflictError
│   ├── routes/auth.ts              # /auth/register, /login, /refresh, /logout, /me
│   ├── routes/game.ts              # requireAuth + перевірка власника, новий PUT
│   ├── storage/game.ts             # createGame з ownerId, replaceGame для PUT
│   └── app.ts                      # cookie-parser, CORS з credentials, /auth
├── tests/
│   ├── env.ts                      # JWT_SECRET для тестів
│   ├── helpers.ts                  # registerAndLogin, findCookie
│   ├── auth.test.ts                # інтеграційні тести /auth/*
│   ├── game.auth.test.ts           # 401/403, власник запису
│   └── user.model.test.ts          # хешування пароля
├── .env.example                    # + JWT_SECRET
└── compose.yaml                    # + JWT_SECRET для локального стенда
```

Нові залежності: `bcryptjs`, `jsonwebtoken`, `cookie-parser`, а також типи
`@types/jsonwebtoken`, `@types/cookie-parser`.

## Завдання 1 — Реєстрація з хешуванням пароля

**Модель `User`** (`src/models/user.model.ts`): поля `email`, `password` (лише
хеш) і `createdAt`. На `email` створено унікальний індекс, тому база сама не
дозволить дублікатів. Поле `password` має `select: false`, тобто хеш не
потрапляє у вибірки, якщо його не запитати явно, а `toJSON` додатково видаляє
його з відповіді.

**Хешування винесено в pre-save hook** і виконується лише тоді, коли пароль
новий або змінений. Інакше кожен `save()` хешував би вже готовий хеш, і
користувач не зміг би увійти:

```ts
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, BCRYPT_ROUNDS); // 10 раундів
});
```

Сіль bcrypt генерує автоматично і зберігає в самому рядку хешу, тому однакові
паролі різних користувачів мають різні хеші.

**`POST /auth/register`**: Zod-схема нормалізує email (обрізає пробіли,
переводить у нижній регістр) і перевіряє формат. Пароль має бути від 8 до 72
символів, бо bcrypt враховує лише перші 72 байти.

| Ситуація | Відповідь |
|---|---|
| Успішна реєстрація | `201 {"id","email","createdAt"}` без пароля і хешу |
| Пошта вже зареєстрована | `409 {"error":"User with this email is already registered"}` |
| Некоректна пошта або короткий пароль | `400 {"error":"Validation failed","issues":[...]}` |

Якщо дві реєстрації з однією поштою прийдуть одночасно, унікальний індекс
поверне помилку E11000, яку `errorHandler` також перетворить на 409.

## Завдання 2 — Логін з access- і refresh-токенами

`src/services/token.service.ts` відповідає за токени:

| Токен | Строк дії | Cookie | Шлях cookie |
|---|---|---|---|
| access | 15 хвилин | `access_token` | `/` |
| refresh | 30 днів | `refresh_token` | `/auth` (браузер не надсилає його з кожним запитом) |

Обидві cookies мають прапорці `httpOnly` (недоступні з JavaScript, захист від
XSS), `secure` (лише HTTPS; `localhost` браузери вважають безпечним) і
`sameSite=strict` (не надсилаються з чужих сайтів, захист від CSRF). У payload
лежить лише `sub` (id користувача) і `type` (`access` або `refresh`), щоб
refresh-токен не можна було використати замість access-токена.

| Ендпоінт | Дія |
|---|---|
| `POST /auth/login` | Шукає користувача, перевіряє пароль через `bcrypt.compare`, видає обидва токени в cookies. Тіло відповіді містить лише дані користувача, токенів у ньому немає. Для неіснуючої пошти й неправильного пароля відповідь однакова: `401 {"error":"Invalid email or password"}` |
| `POST /auth/refresh` | Перевіряє refresh-токен з cookie і видає нову пару токенів (ротація). Якщо користувача вже видалено, повертає 401 |
| `POST /auth/logout` | Очищає обидві cookies, `204` |
| `GET /auth/me` | Повертає поточного користувача (зручно перевірити, що сесія активна) |

Секрет підпису `JWT_SECRET` читається зі змінної середовища. Без нього сервер
не видасть непідписаний токен, а поверне 500. Локально секрет задається у `.env`
(шаблон у `.env.example`), на сервері у змінних середовища Clever Cloud:

```bash
clever env set JWT_SECRET "$(openssl rand -hex 32)"
```

## Завдання 3 — Захищені маршрути та власник запису

**`requireAuth`** (`src/middleware/requireAuth.ts`) читає `access_token` з
cookie, перевіряє підпис, строк дії й тип токена і записує id користувача в
`req.userId`. Тип `Request` розширено через declaration merging. У разі
помилки відповідь `401 {"error":"Unauthorized"}` без подробиць.

**Політика доступу** (зафіксована коментарем у `src/routes/game.ts`):

| Маршрут | Доступ |
|---|---|
| `GET /api/games`, `/api/games/quick`, `/api/games/:id` | публічно |
| `POST /api/games` | автентифікований користувач |
| `PUT`, `PATCH`, `DELETE /api/games/:id` | лише власник запису |

У схемі гри з'явилося поле `ownerId` (`ObjectId`, `ref: 'User'`, з індексом).
При `POST` воно заповнюється з `req.userId`; значення `ownerId` з тіла запиту
Zod-схема відкидає, тому підмінити власника неможливо.

Для `PUT`, `PATCH` і `DELETE` маршрут спочатку завантажує гру і лише потім
перевіряє власника. Тому для неіснуючої гри відповідь 404, а для чужої
`403 {"error":"You can modify only your own games"}`. Додано `PUT` (повна заміна
даних гри, яку вимагає завдання): `id`, `ownerId` і `createdAt` зберігаються,
а необов'язковий опис, якого немає в запиті, видаляється.

## Перевірка вручну

```bash
API=https://<прізвище>-<група>-api.cleverapps.io

curl -X POST $API/auth/register -H "Content-Type: application/json" \
  -d '{"email":"student@example.com","password":"super-secret-1"}'

# -c / -b зберігають і передають cookies
curl -c jar.txt -X POST $API/auth/login -H "Content-Type: application/json" \
  -d '{"email":"student@example.com","password":"super-secret-1"}'

curl -b jar.txt -X POST $API/api/games -H "Content-Type: application/json" \
  -d '{"title":"Azul","minPlayers":2,"maxPlayers":4,"playTimeMinutes":40,"difficulty":"easy"}'

curl -X POST $API/api/games -H "Content-Type: application/json" -d '{}'   # 401
curl -b jar.txt -c jar.txt -X POST $API/auth/refresh                       # 204, нові cookies
curl -b jar.txt -c jar.txt -X POST $API/auth/logout                        # 204
```

## Тести

Інтеграційні тести (Jest + Supertest + mongodb-memory-server):

| Файл | Що перевіряє |
|---|---|
| `auth.test.ts` | реєстрація (201 без хешу, хеш у БД, нормалізація email, 409, 400), логін (cookies з httpOnly/secure/sameSite, однаковий 401), refresh (нова пара, 401 без cookie, підроблений чи прострочений токен, видалений користувач), logout, `/auth/me`, відсутній `JWT_SECRET` |
| `game.auth.test.ts` | 401 для POST/PUT/PATCH/DELETE без токена, прострочений і підроблений токен, refresh замість access, публічні GET, `ownerId` з токена, зміни власником, 403 для чужої гри, 404 раніше за 403 |
| `user.model.test.ts` | хеш замість пароля, різна сіль, повторний `save()` не перехешовує пароль, `comparePassword` |
| `game.test.ts`, `game.model.test.ts` | тести з лаб. 3–6, тепер з автентифікованим користувачем |

```
Test Suites: 7 passed, 7 total
Tests:       124 passed, 124 total
All files    | 100 | 100 | 100 | 100 |
```

Поріг покриття з лаб. 6 (`coverageThreshold`) виконується, тому задача `test`
у конвеєрі GitLab CI залишається зеленою.

## Деплой

Порядок той самий, що в лаб. 6, додається лише секрет:

1. `clever env set JWT_SECRET "$(openssl rand -hex 32)"`.
2. Пуш у `main` на GitLab запускає build, потім test, потім deploy.
3. На задеплоєній версії перевірити реєстрацію, логін і захищений CRUD
   командами з розділу «Перевірка вручну».

## Висновок

Паролі зберігаються лише як хеші bcrypt з автоматичною сіллю, а хешування
винесено в модель, тому його неможливо забути в іншому місці коду. Схема
access + refresh у httpOnly cookies поєднує короткий строк дії токена, яким
підтверджується кожен запит, із зручністю для користувача. Middleware
`requireAuth` і перевірка `ownerId` розділяють автентифікацію (хто ти, 401) та
авторизацію (чи можна тобі це робити, 403).
