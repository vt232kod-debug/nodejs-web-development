import 'dotenv/config';
import app from './app';
import { connectDB, disconnectDB } from './config/database';

// Clever Cloud передає порт у змінній PORT (за замовчуванням 8080)
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;
/** Слухаємо всі інтерфейси: інакше зворотний проксі платформи не дістане застосунок. */
const HOST = '0.0.0.0';

async function start(): Promise<void> {
  // Спочатку база даних, і лише потім приймаємо HTTP-запити
  await connectDB();

  const server = app.listen(PORT, HOST, () => {
    console.log(`Сервер запущено на http://${HOST}:${PORT}`);
  });

  /** Graceful shutdown: дати серверу дообробити запити і закрити з'єднання з БД. */
  async function shutdown(signal: string): Promise<void> {
    console.log(`Отримано ${signal}, завершення роботи...`);
    server.close(async () => {
      await disconnectDB();
      console.log('HTTP-сервер і з\'єднання з MongoDB закрито');
      process.exit(0);
    });
  }

  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

start().catch((err: unknown) => {
  console.error('Не вдалося запустити сервер:', err);
  process.exit(1);
});
