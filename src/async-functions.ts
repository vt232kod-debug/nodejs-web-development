/**
 * Лабораторна робота №1 — Асинхронна обробка даних у TypeScript.
 * Усі функції експортуються з цього файлу.
 */

export interface UserProfile {
  id: string;
  name: string;
  email: string;
}

/**
 * Створює Promise, що завершується через вказаний час.
 * @param ms кількість мілісекунд затримки
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Симулює паралельне завантаження профілів користувачів з сервера.
 * Кожен запит має випадкову затримку 50–150 мс,
 * усі запити виконуються паралельно через Promise.all.
 */
export async function fetchUserProfiles(userIds: string[]): Promise<UserProfile[]> {
  if (userIds.length === 0) {
    return [];
  }

  const requests: Promise<UserProfile>[] = userIds.map(async (id: string): Promise<UserProfile> => {
    const ms: number = 50 + Math.random() * 100; // 50–150 мс
    await delay(ms);
    return {
      id,
      name: `User ${id}`,
      email: `user${id}@example.com`,
    };
  });

  return Promise.all(requests);
}

/**
 * Виконує асинхронну операцію з автоматичними повторними спробами при помилці.
 * При помилці чекає 100 мс і пробує знову, максимум maxRetries спроб.
 * Якщо всі спроби провалилися — викидає останню помилку.
 */
export async function retryOperation(
  operation: () => Promise<unknown>,
  maxRetries: number = 3
): Promise<unknown> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    console.log(`Спроба ${attempt}...`);
    try {
      return await operation();
    } catch (error) {
      lastError = error;
      if (attempt < maxRetries) {
        await delay(100);
      }
    }
  }

  throw lastError;
}

/**
 * Обробляє великий масив елементів партіями (batches) послідовно.
 * Кожна партія обробляється функцією processor, результати збираються в один масив.
 */
export async function processInBatches(
  items: number[],
  batchSize: number,
  processor: (batch: number[]) => Promise<number[]>
): Promise<number[]> {
  const results: number[] = [];
  const total: number = Math.ceil(items.length / batchSize);

  for (let i = 0; i < items.length; i += batchSize) {
    const batch: number[] = items.slice(i, i + batchSize);
    const batchNumber: number = Math.floor(i / batchSize) + 1;
    console.log(`Обробка партії ${batchNumber}/${total}...`);
    const processed: number[] = await processor(batch);
    results.push(...processed);
  }

  return results;
}

/**
 * Виконує Promise з обмеженням часу виконання через Promise.race.
 * Якщо promise не завершився за timeoutMs — викидає помилку.
 */
export async function raceWithTimeout(
  promise: Promise<unknown>,
  timeoutMs: number
): Promise<unknown> {
  const timeout: Promise<never> = new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error(`Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]);
}
