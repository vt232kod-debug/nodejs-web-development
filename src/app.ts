import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import gamesRouter from './routes/game';
import healthRouter from './routes/health';
import authRouter from './routes/auth';
import { errorHandler } from './middleware/errorHandler';

/**
 * Конфігурація Express-застосунку.
 * app.ts НЕ викликає listen() — це дозволяє Supertest
 * керувати сервером самостійно в інтеграційних тестах.
 */
const app = express();

// Healthcheck — перед усіма middleware, щоб працював безумовно
app.use('/health', healthRouter);

// credentials: true + віддзеркалення Origin — щоб браузер надсилав cookies з фронтенду
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());
// Токени автентифікації передаються в httpOnly cookies
app.use(cookieParser());

app.use('/auth', authRouter);
app.use('/api/games', gamesRouter);

// Обробник помилок реєструється останнім
app.use(errorHandler);

export default app;
