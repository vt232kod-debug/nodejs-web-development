import {
  delay,
  fetchUserProfiles,
  retryOperation,
  processInBatches,
  raceWithTimeout,
  UserProfile,
} from './async-functions';

let consoleSpy: jest.SpyInstance;

beforeEach(() => {
  consoleSpy = jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  consoleSpy.mockRestore();
  jest.useRealTimers();
});

describe('delay()', () => {
  it('should resolve only after the given time', async () => {
    jest.useFakeTimers();
    let resolved = false;

    const promise = delay(1000).then(() => {
      resolved = true;
    });

    await jest.advanceTimersByTimeAsync(999);
    expect(resolved).toBe(false);

    await jest.advanceTimersByTimeAsync(1);
    await promise;
    expect(resolved).toBe(true);
  });

  it('should resolve with undefined', async () => {
    jest.useFakeTimers();
    const promise = delay(100);
    await jest.advanceTimersByTimeAsync(100);
    await expect(promise).resolves.toBeUndefined();
  });
});

describe('fetchUserProfiles()', () => {
  it('should return an empty array for empty userIds', async () => {
    const profiles = await fetchUserProfiles([]);
    expect(profiles).toEqual([]);
    expect(profiles).toHaveLength(0);
  });

  it('should return a correctly shaped profile for each id', async () => {
    jest.useFakeTimers();
    const promise = fetchUserProfiles(['1', '2', '3']);
    await jest.advanceTimersByTimeAsync(150);
    const profiles: UserProfile[] = await promise;

    expect(profiles).toHaveLength(3);
    expect(profiles[0]).toMatchObject({
      id: '1',
      name: 'User 1',
      email: 'user1@example.com',
    });
    expect(profiles[2]).toHaveProperty('email', 'user3@example.com');
  });

  it('should load profiles in parallel (all done within max single delay)', async () => {
    jest.useFakeTimers();
    const promise = fetchUserProfiles(['1', '2', '3', '4', '5']);

    // Послідовне завантаження тривало б до 5 × 150 мс = 750 мс.
    // Паралельне — не довше за максимальну одиночну затримку (150 мс).
    await jest.advanceTimersByTimeAsync(150);
    const profiles = await promise;

    expect(profiles).toHaveLength(5);
    expect(profiles.map((p) => p.id)).toContain('4');
  });
});

describe('retryOperation()', () => {
  it('should return the result on the first successful attempt', async () => {
    const operation = jest.fn<Promise<number>, []>().mockResolvedValue(42);

    const result = await retryOperation(operation, 3);

    expect(result).toBe(42);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('should retry after failures and eventually succeed', async () => {
    jest.useFakeTimers();
    const operation = jest
      .fn<Promise<string>, []>()
      .mockRejectedValueOnce(new Error('Тимчасова помилка'))
      .mockRejectedValueOnce(new Error('Тимчасова помилка'))
      .mockResolvedValue('Успіх!');

    const promise = retryOperation(operation, 3);
    await jest.advanceTimersByTimeAsync(300);

    await expect(promise).resolves.toBe('Успіх!');
    expect(operation).toHaveBeenCalledTimes(3);
    expect(consoleSpy).toHaveBeenCalledWith('Спроба 1...');
    expect(consoleSpy).toHaveBeenCalledWith('Спроба 3...');
  });

  it('should throw the last error when all attempts fail', async () => {
    jest.useFakeTimers();
    const operation = jest
      .fn<Promise<never>, []>()
      .mockRejectedValueOnce(new Error('Помилка 1'))
      .mockRejectedValue(new Error('Остання помилка'));

    const promise = retryOperation(operation, 2);
    // Обробник .rejects приєднуємо ДО просування часу
    const assertion = expect(promise).rejects.toThrow('Остання помилка');
    await jest.advanceTimersByTimeAsync(200);
    await assertion;

    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('should use the default maxRetries = 3 when not provided', async () => {
    jest.useFakeTimers();
    const operation = jest.fn<Promise<never>, []>().mockRejectedValue(new Error('boom'));

    const promise = retryOperation(operation);
    const assertion = expect(promise).rejects.toThrow('boom');
    await jest.advanceTimersByTimeAsync(300);
    await assertion;

    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('should infer the result type from the operation (generics)', async () => {
    const result = await retryOperation(async () => ({ ok: true }));
    // Тип result виведено автоматично як { ok: boolean }
    expect(result.ok).toBe(true);
  });
});

describe('processInBatches()', () => {
  it('should split items into batches and return all results in order', async () => {
    const processor = jest.fn(async (batch: number[]): Promise<number[]> =>
      batch.map((n) => n * 2)
    );

    const results = await processInBatches([1, 2, 3, 4, 5, 6, 7, 8], 3, processor);

    expect(processor).toHaveBeenCalledTimes(3);
    expect(processor).toHaveBeenCalledWith([1, 2, 3]);
    expect(processor).toHaveBeenCalledWith([7, 8]);
    expect(results).toEqual([2, 4, 6, 8, 10, 12, 14, 16]);
  });

  it('should process batches sequentially, not in parallel', async () => {
    let active = 0;
    let maxActive = 0;

    const processor = async (batch: number[]): Promise<number[]> => {
      active++;
      maxActive = Math.max(maxActive, active);
      await delay(10);
      active--;
      return batch;
    };

    await processInBatches([1, 2, 3, 4], 2, processor);

    expect(maxActive).toBe(1);
  });

  it('should log progress for each batch', async () => {
    await processInBatches([1, 2, 3], 2, async (b) => b);

    expect(consoleSpy).toHaveBeenCalledTimes(2);
    expect(consoleSpy).toHaveBeenCalledWith('Обробка партії 1/2...');
    expect(consoleSpy).toHaveBeenCalledWith('Обробка партії 2/2...');
  });

  it('should support different input and output types (generics T, R)', async () => {
    const results = await processInBatches(
      ['a', 'bb', 'ccc'],
      2,
      async (batch: string[]): Promise<number[]> => batch.map((s) => s.length)
    );

    expect(results).toEqual([1, 2, 3]);
  });

  it('should return an empty array and never call processor for empty items', async () => {
    const processor = jest.fn(async (batch: number[]): Promise<number[]> => batch);

    const results = await processInBatches([], 3, processor);

    expect(results).toEqual([]);
    expect(processor).not.toHaveBeenCalled();
  });
});

describe('raceWithTimeout()', () => {
  it('should resolve with the promise result when it is faster than the timeout', async () => {
    jest.useFakeTimers();
    const fast = delay(50).then(() => 'Готово');

    const promise = raceWithTimeout(fast, 100);
    await jest.advanceTimersByTimeAsync(50);

    await expect(promise).resolves.toBe('Готово');
  });

  it('should reject with a timeout error when the promise is too slow', async () => {
    jest.useFakeTimers();
    const slow = delay(200).then(() => 'Готово');

    const promise = raceWithTimeout(slow, 100);
    const assertion = expect(promise).rejects.toThrow('Operation timed out after 100ms');
    await jest.advanceTimersByTimeAsync(200);

    await assertion;
  });
});
