import { MongoMemoryServer } from 'mongodb-memory-server';
import mongoose from 'mongoose';

let mongod: MongoMemoryServer | undefined;

/** Піднімає MongoDB у пам'яті та підключає до неї Mongoose. */
export async function startTestDB(): Promise<void> {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  // Чекаємо побудови індексів (зокрема унікального) до першого тесту
  await Promise.all(Object.values(mongoose.models).map((m) => m.init()));
}

/** Відключає Mongoose і зупиняє сервер БД. */
export async function stopTestDB(): Promise<void> {
  await mongoose.disconnect();
  await mongod?.stop();
}

/** Очищає колекції між тестами, зберігаючи індекси. */
export async function clearTestDB(): Promise<void> {
  const collections = Object.values(mongoose.connection.collections);
  await Promise.all(collections.map((c) => c.deleteMany({})));
}
