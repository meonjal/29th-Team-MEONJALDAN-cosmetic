import { AdminApiModule } from '../src/app/admin-api.module';
import { UserApiModule } from '../src/app/user-api.module';
import { AppModule } from '../src/app/app.module';
import { createModuleApp, createOpenApiDocument } from '../src/app/http-app';
import request from 'supertest';

it('각 실행 모듈은 자기 경로와 공통 헬스 체크만 제공한다', async () => {
  const paths = async (root: typeof AppModule, forbidden?: string) => {
    const app = await createModuleApp(root, { logger: false });
    try {
      await app.init();
      if (forbidden)
        await request(app.getHttpServer()).post(forbidden).expect(404);
      if (root === AdminApiModule) {
        await request(app.getHttpServer())
          .post('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db/comments')
          .expect(404);
        await request(app.getHttpServer()).post('/api/posts').expect(404);
        await request(app.getHttpServer())
          .put('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db/like')
          .expect(404);
      }
      await request(app.getHttpServer())
        .get('/health/liveness')
        .expect(200, { status: 'ok' });
      const readiness = await request(app.getHttpServer()).get(
        '/health/readiness',
      );
      expect([200, 503]).toContain(readiness.status);
      const documented = Object.keys(createOpenApiDocument(app).paths);
      for (const url of [
        '/health/liveness',
        '/health/readiness',
        '/api/test',
        '/api/health',
        '/api/ready',
      ]) {
        expect(documented).not.toContain(url);
      }
      return documented.sort();
    } finally {
      await app.close();
    }
  };
  const all = await paths(AppModule);
  expect(await paths(UserApiModule, '/api/admin/brands')).toEqual(
    all.filter((p) => !p.startsWith('/api/admin/')),
  );
  expect(await paths(AdminApiModule, '/api/users/logout')).toEqual(
    all.filter((p) => p.startsWith('/api/admin/')),
  );
});
