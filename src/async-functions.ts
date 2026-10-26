/**
 * Лабораторна робота №2 — функції з Лабораторної роботи №1,
 * типізовані через generics (Завдання 1). Логіка не змінена.
 */

export interface UserProfile {
  id: string;
  name: string;
  email: string;
}

/**
 * Створює Promise, що завершується через вказаний час.
 */
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

/**
 * Симулює паралельне завантаження профілів користувачів з сервера.
 * Кожен запит має випадкову затримку 50–150 мс (Promise.all).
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
 * Виконує асинхронну операцію з повторними спробами при помилці.
 * Тип результату T виводиться з переданої операції.
 */
export async function retryOperation<T>(
  operation: () => Promise<T>,
  maxRetries: number = 3
): Promise<T> {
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
 * Обробляє масив елементів типу T партіями послідовно,
 * processor перетворює партію T[] на R[].
 */
export async function processInBatches<T, R>(
  items: T[],
  batchSize: number,
  processor: (batch: T[]) => Promise<R[]>
): Promise<R[]> {
  const results: R[] = [];
  const total: number = Math.ceil(items.length / batchSize);

  for (let i = 0; i < items.length; i += batchSize) {
    const batch: T[] = items.slice(i, i + batchSize);
    const batchNumber: number = Math.floor(i / batchSize) + 1;
    console.log(`Обробка партії ${batchNumber}/${total}...`);
    const processed: R[] = await processor(batch);
    results.push(...processed);
  }

  return results;
}

/**
 * Виконує Promise<T> з обмеженням часу виконання через Promise.race.
 */
export async function raceWithTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number
): Promise<T> {
  const timeout: Promise<never> = new Promise((_, reject) => {
    setTimeout(() => {
      reject(new Error(`Operation timed out after ${timeoutMs}ms`));
    }, timeoutMs);
  });

  return Promise.race([promise, timeout]);
}
