import mongoose from 'mongoose';

/**
 * Підключення до MongoDB. Рядок підключення читається зі змінної
 * середовища MONGODB_URI (файл .env, у репозиторій не потрапляє).
 */
export async function connectDB(uri = process.env.MONGODB_URI): Promise<void> {
  if (!uri) {
    throw new Error('MONGODB_URI is not defined');
  }

  // Обробники подій з'єднання: про втрату зв'язку дізнаємося з логів,
  // а не з падіння запитів
  mongoose.connection.on('error', (err) => {
    console.error('Помилка з\'єднання з MongoDB:', err.message);
  });
  mongoose.connection.on('disconnected', () => {
    console.warn('З\'єднання з MongoDB розірвано');
  });

  await mongoose.connect(uri);
  console.log(
    `MongoDB підключено: ${mongoose.connection.host}/${mongoose.connection.name}`
  );
}

/** Коректне закриття з'єднання — використовується у graceful shutdown. */
export async function disconnectDB(): Promise<void> {
  await mongoose.connection.close();
}
