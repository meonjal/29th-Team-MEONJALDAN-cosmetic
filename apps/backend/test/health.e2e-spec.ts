import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app/create-app';

describe('GET /api/health', () => {
  let app: INestApplication;

  beforeAll(async () => {
    app = await createApp({ logger: false });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('checks a live database when configured and fails closed otherwise', async () => {
    const response = await request(app.getHttpServer()).get('/api/ready');
    const configured = Boolean(
      process.env.PGPASSWORD_FILE || process.env.PGPASSWORD,
    );
    expect(response.status).toBe(configured ? 200 : 503);
    if (configured) expect(response.body).toEqual({ status: 'ok' });
  });

  it('reports the revision only after a successful database query', async () => {
    const response = await request(app.getHttpServer()).get('/api/test');
    if (process.env.PGPASSWORD_FILE || process.env.PGPASSWORD) {
      expect(response.status).toBe(200);
      expect(response.headers['cache-control']).toBe('no-store');
      expect(response.body).toEqual({ status: 'ok', revision: 'local' });
    } else {
      expect(response.status).toBe(503);
    }
  });

  it('200과 상태 ok를 돌려준다', async () => {
    const response = await request(app.getHttpServer()).get('/api/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'ok' });
  });
});
