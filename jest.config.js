module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  // Змінні середовища для тестів (JWT_SECRET) задаються до завантаження застосунку
  setupFiles: ['<rootDir>/tests/env.ts'],
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts'],
  // Перший запуск mongodb-memory-server завантажує бінарник mongod
  testTimeout: 30000,
  // Задача test у CI падає, якщо покриття опуститься нижче порогу
  coverageThreshold: {
    global: { statements: 95, branches: 90, functions: 95, lines: 95 },
  },
};
