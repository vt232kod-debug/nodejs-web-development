# Звіт — Лабораторна робота №2

**Тема:** Unit-тестування асинхронного коду з Jest

## Структура проєкту

```
lab2/
├── src/
│   ├── async-functions.ts        # функції з ЛР№1, типізовані через generics
│   └── async-functions.test.ts   # unit-тести (17 тестів)
├── jest.config.js                # preset ts-jest, testEnvironment node
├── tsconfig.json
└── package.json
```

## Запуск

```bash
npm install
npm test                 # запуск тестів
npm run test:coverage    # тести + покриття коду
```

## Завдання 1 — Generics

Сигнатури функцій змінено так, щоб TypeScript виводив тип результату
автоматично; логіка не змінювалася:

- `retryOperation<T>(operation: () => Promise<T>, maxRetries = 3): Promise<T>` —
  тип результату виводиться з переданої операції:
  `const r = await retryOperation(async () => 42)` → `r: number`.
- `processInBatches<T, R>(items: T[], batchSize, processor: (batch: T[]) => Promise<R[]>): Promise<R[]>` —
  окремі параметри для типу вхідних елементів `T` і результату `R`
  (у тестах показано перетворення `string[] → number[]`).
- `raceWithTimeout<T>(promise: Promise<T>, timeoutMs): Promise<T>` —
  зберігає тип обгорнутого Promise.

## Завдання 2 — Налаштування Jest

Встановлено `jest`, `ts-jest`, `@types/jest`. `jest.config.js`:

```js
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  collectCoverageFrom: ['src/async-functions.ts'],
};
```

Скрипти `test`, `test:watch`, `test:coverage` додано в `package.json`.

## Пояснення тестів

Тести організовано в `describe`-блоки — один блок на функцію.

### `delay()` — 2 тести
Fake timers (`jest.useFakeTimers`) дозволяють перевірити, що Promise
не виконався на 999 мс і виконався на 1000 мс, без реального очікування.

### `fetchUserProfiles()` — 3 тести
- порожній масив → `[]` (`toEqual`, `toHaveLength`);
- структура профілю (`toMatchObject`, `toHaveProperty`);
- паралельність: після просування часу лише на 150 мс (максимальна
  одиночна затримка) всі 5 профілів готові — послідовне завантаження
  потребувало б до 750 мс.

### `retryOperation()` — 5 тестів
- успіх з першої спроби (`toHaveBeenCalledTimes(1)`);
- retry після двох помилок (`mockRejectedValueOnce` → `mockResolvedValue`,
  перевірка логів `Спроба n...` через spy);
- всі спроби провалились → викидається остання помилка. **Важливо:**
  обробник `.rejects` приєднується ДО `advanceTimersByTimeAsync`,
  інакше Jest не зловить помилку;
- дефолтний `maxRetries = 3` — виклик без другого аргументу (покриття
  гілки дефолтного параметра);
- виведення типу результату через generics.

### `processInBatches()` — 5 тестів
- розбиття на партії та порядок результатів (`toHaveBeenCalledWith([1,2,3])`);
- послідовність: лічильник активних викликів processor ніколи не
  перевищує 1 (`maxActive === 1`);
- логування прогресу (`jest.spyOn(console, 'log')`,
  `toHaveBeenCalledWith('Обробка партії 1/2...')`);
- generics `T → R`: `string[] → number[]`;
- порожній масив → `[]`, processor не викликається (`not.toHaveBeenCalled`).

### `raceWithTimeout()` — 2 тести
- швидка операція перемагає таймаут → результат;
- повільна операція → помилка `Operation timed out after 100ms`
  (`.rejects.toThrow`, обробник приєднано до просування часу).

### Lifecycle hooks

`beforeEach` створює spy на `console.log` (глушить вивід і дозволяє
перевіряти логування), `afterEach` відновлює spy та повертає реальні
таймери (`jest.useRealTimers`) — кожен тест ізольований.

## Результат `npm run test:coverage`

```
--------------------|---------|----------|---------|---------|
File                | % Stmts | % Branch | % Funcs | % Lines |
--------------------|---------|----------|---------|---------|
All files           |     100 |      100 |     100 |     100 |
 async-functions.ts |     100 |      100 |     100 |     100 |
--------------------|---------|----------|---------|---------|
Tests: 17 passed, 17 total
```

Досягнуто **100% покриття** за всіма метриками (statements, branches,
functions, lines); гілку дефолтного параметра `maxRetries` покрито
викликом `retryOperation(op)` без явного значення.
