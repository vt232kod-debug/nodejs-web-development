module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  collectCoverageFrom: ['src/**/*.ts', '!src/server.ts'],
  // Перший запуск mongodb-memory-server завантажує бінарник mongod
  testTimeout: 30000,
};
