/** Помилка застосунку з HTTP-статусом. */
export class AppError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
    this.name = 'AppError';
  }
}

/** Ресурс не знайдено — 404. */
export class NotFoundError extends AppError {
  constructor(message: string) {
    super(message, 404);
    this.name = 'NotFoundError';
  }
}

/** Немає валідної автентифікації — 401. Подробиці навмисно не розкриваються. */
export class UnauthorizedError extends AppError {
  constructor(message = 'Unauthorized') {
    super(message, 401);
    this.name = 'UnauthorizedError';
  }
}

/** Користувач автентифікований, але не має прав на дію — 403. */
export class ForbiddenError extends AppError {
  constructor(message: string) {
    super(message, 403);
    this.name = 'ForbiddenError';
  }
}

/** Конфлікт з наявними даними (наприклад, email уже зареєстровано) — 409. */
export class ConflictError extends AppError {
  constructor(message: string) {
    super(message, 409);
    this.name = 'ConflictError';
  }
}
