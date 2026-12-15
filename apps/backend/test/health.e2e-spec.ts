import { INestApplication, Logger } from '@nestjs/common';
import request from 'supertest';
import { createApp } from '../src/app/create-app';

describe('GET /api/health', () => {
  let app: INestApplication;

  const canActivate = jest.fn(() => true);
  beforeAll(async () => {
    if (process.env.COSMETIC_PG_SERVICE_PASSWORD_FILE) {
      process.env.PGPASSWORD_FILE =
        process.env.COSMETIC_PG_SERVICE_PASSWORD_FILE;
    }
    app = await createApp({ logger: false });
    app.useGlobalGuards({ canActivate });
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('checks a live database when configured and fails closed otherwise', async () => {
    const response = await request(app.getHttpServer()).get('/api/ready');
    const configured = Boolean(
      process.env.DATABASE_URL ||
      process.env.PGPASSWORD_FILE ||
      process.env.PGPASSWORD,
    );
    expect(response.status).toBe(configured ? 200 : 503);
    if (configured) expect(response.body).toEqual({ status: 'ok' });
  });

  it('reports the revision only after a successful database query', async () => {
    const response = await request(app.getHttpServer()).get('/api/test');
    if (
      process.env.DATABASE_URL ||
      process.env.PGPASSWORD_FILE ||
      process.env.PGPASSWORD
    ) {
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
    expect(response.body).toEqual({ data: { status: 'ok' } });
  });
  it('예상 밖 오류는 서버 메시지를 숨기고 요청 ID로 로그와 연결한다', async () => {
    canActivate.mockImplementationOnce(() => {
      throw new Error('private-information');
    });
    const log = jest
      .spyOn(Logger.prototype, 'error')
      .mockImplementation(() => undefined);
    try {
      const response = await request(app.getHttpServer())
        .get('/api/health?token=private-information')
        .set('Authorization', 'Bearer private-information')
        .expect(500);
      const requestId = response.headers['x-request-id'];
      expect(requestId).toMatch(/^[a-f0-9-]{36}$/);
      expect(response.body).toEqual({
        error: {
          code: 'INTERNAL_ERROR',
          message: '서버에서 요청을 처리하지 못했습니다.',
        },
      });
      expect(log).toHaveBeenCalledWith({
        '요청 ID': requestId,
        '상태 코드': 500,
        '요청 메서드': 'GET',
        '경로 패턴': '/api/health',
        '응답 완료': true,
        '소요 시간(ms)': expect.any(Number),
      });
      expect(JSON.stringify(log.mock.calls)).not.toContain(
        'private-information',
      );
    } finally {
      log.mockRestore();
    }
  });
});
