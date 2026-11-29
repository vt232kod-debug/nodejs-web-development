import express from 'express';
import cors from 'cors';
import gamesRouter from './routes/game';
import healthRouter from './routes/health';
import { errorHandler } from './middleware/errorHandler';

/**
 * Конфігурація Express-застосунку.
 * app.ts НЕ викликає listen() — це дозволяє Supertest
 * керувати сервером самостійно в інтеграційних тестах.
 */
const app = express();

// Healthcheck — перед усіма middleware, щоб працював безумовно
app.use('/health', healthRouter);

app.use(cors());
app.use(express.json());

app.use('/api/games', gamesRouter);

// Обробник помилок реєструється останнім
app.use(errorHandler);

export default app;
