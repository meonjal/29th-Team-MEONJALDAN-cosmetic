import { AdminApiModule } from '../src/app/admin-api.module';
import { UserApiModule } from '../src/app/user-api.module';
import { AppModule } from '../src/app/app.module';
import {
  createModuleApp,
  setupSwagger,
  type ApiService,
} from '../src/app/http-app';
import type { OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';

it('각 실행 모듈은 자기 경로와 공통 헬스 체크만 제공한다', async () => {
  const paths = async (
    root: typeof AppModule,
    service: ApiService,
    forbidden?: string,
  ) => {
    const app = await createModuleApp(root, { logger: false });
    try {
      setupSwagger(app, service);
      await app.init();
      if (forbidden)
        await request(app.getHttpServer()).post(forbidden).expect(404);
      if (root === AdminApiModule) {
        await request(app.getHttpServer())
          .get('/api/users/me/notifications')
          .expect(404);
        await request(app.getHttpServer())
          .patch('/api/users/me/notification-settings')
          .expect(404);
        const follow = '/api/users/28c229c8-87dd-4af3-a5a5-2e482a58a0db/follow';
        await request(app.getHttpServer()).put(follow).expect(404);
        await request(app.getHttpServer()).delete(follow).expect(404);
        await request(app.getHttpServer())
          .put('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db/bookmark')
          .expect(404);
        await request(app.getHttpServer())
          .delete('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db/bookmark')
          .expect(404);
        await request(app.getHttpServer())
          .post('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db/comments')
          .expect(404);
        await request(app.getHttpServer()).post('/api/posts').expect(404);
        await request(app.getHttpServer())
          .delete('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db/like')
          .expect(404);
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
      const api = request(app.getHttpServer());
      const { body: document }: { body: OpenAPIObject } = await api
        .get('/docs-json')
        .expect(200);
      const [title, schemes] = (
        {
          local: [
            'Cosmetic API',
            {
              session: 'cosmetic_session',
              adminSession: 'cosmetic_admin_session',
            },
          ],
          'user-api': ['Cosmetic User API', { session: 'cosmetic_session' }],
          'admin-api': [
            'Cosmetic Admin API',
            { adminSession: 'cosmetic_admin_session' },
          ],
        } as const
      )[service];
      const ui = await api.get('/docs').expect(200);
      expect(ui.text).toContain('<title>' + title + '</title>');
      expect(document.info.title).toBe(title);
      const auth = document.components?.securitySchemes ?? {};
      expect(Object.keys(auth).sort()).toEqual(Object.keys(schemes).sort());
      for (const [key, name] of Object.entries(schemes)) {
        expect(auth[key]).toMatchObject({ type: 'apiKey', in: 'cookie', name });
        if (service !== 'local')
          expect(document.info.description).toContain(name);
      }
      for (const path of Object.values(document.paths)) {
        for (const method of [
          'get',
          'post',
          'put',
          'patch',
          'delete',
        ] as const) {
          for (const requirement of path[method]?.security ?? []) {
            for (const key of Object.keys(requirement))
              expect(auth).toHaveProperty(key);
          }
        }
      }
      const documented = Object.keys(document.paths);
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
  const all = await paths(AppModule, 'local');
  expect(await paths(UserApiModule, 'user-api', '/api/admin/brands')).toEqual(
    all.filter((p) => !p.startsWith('/api/admin/')),
  );
  expect(await paths(AdminApiModule, 'admin-api', '/api/users/logout')).toEqual(
    all.filter((p) => p.startsWith('/api/admin/')),
  );
});
