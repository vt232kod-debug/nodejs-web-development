import request from 'supertest';
import app from '../src/app';
import { name, version } from '../package.json';
import { startTestDB, stopTestDB } from './setup';

describe('GET /health', () => {
  it('returns 503 while MongoDB is not connected', async () => {
    const res = await request(app).get('/health').expect(503);

    expect(res.body).toMatchObject({ status: 'unavailable', database: 'disconnected' });
  });

  it('returns 200 with database state, app name, version and instance when connected', async () => {
    await startTestDB();

    const res = await request(app).get('/health').expect(200);

    expect(res.body).toMatchObject({
      status: 'ok',
      database: 'connected',
      name,
      version,
      instance: 'local',
    });
    expect(typeof res.body.uptime).toBe('number');

    await stopTestDB();
  });

  it('is served before the CORS middleware', async () => {
    const res = await request(app)
      .get('/health')
      .set('Origin', 'http://example.com')
      .expect(503);

    expect(res.headers['access-control-allow-origin']).toBeUndefined();
  });
});
