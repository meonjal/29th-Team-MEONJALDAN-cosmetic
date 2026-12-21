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
      if (root === UserApiModule) {
        for (const path of [
          '/api/users',
          '/api/users/28c229c8-87dd-4af3-a5a5-2e482a58a0db',
        ])
          await request(app.getHttpServer()).get(path).expect(404);
      }
      if (root === AdminApiModule) {
        await request(app.getHttpServer())
          .get('/api/users/me/profile')
          .expect(404);
        await request(app.getHttpServer())
          .get('/api/users/me/notifications')
          .expect(404);
        await request(app.getHttpServer())
          .patch('/api/users/me/notification-settings')
          .expect(404);
        for (const route of [
          'me/account',
          ...['profile', 'followers', 'followings'].map(
            (name) => '28c229c8-87dd-4af3-a5a5-2e482a58a0db/' + name,
          ),
        ]) {
          await request(app.getHttpServer())
            .get('/api/users/' + route)
            .expect(404);
        }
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
        const id = '28c229c8-87dd-4af3-a5a5-2e482a58a0db';
        for (const path of [
          'posts',
          'users/' + id + '/posts',
          'brands/' + id + '/posts',
          'users/me/bookmarks',
          'users/me/following-posts',
        ]) {
          await request(app.getHttpServer())
            .get('/api/' + path)
            .expect(404);
        }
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
      for (const path of ['/api/users', '/api/users/{userId}']) {
        if (service === 'user-api')
          expect(document.paths[path]).toBeUndefined();
        else
          expect(document.paths[path].get?.security).toContainEqual({
            adminSession: [],
          });
      }
      const following = document.paths['/api/users/me/following-posts'];
      if (service === 'admin-api') expect(following).toBeUndefined();
      else
        expect(following?.get).toMatchObject({
          operationId: 'listMyFollowingPosts',
          security: expect.arrayContaining([{ session: [] }]),
        });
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
      expect(documented.some((url) => url.startsWith('/api/admin/'))).toBe(
        false,
      );
      const operations: string[] = [];
      for (const [url, path] of Object.entries(document.paths)) {
        for (const method of [
          'get',
          'post',
          'put',
          'patch',
          'delete',
        ] as const) {
          const operation = path[method];
          if (!operation) continue;
          for (const requirement of operation.security ?? []) {
            for (const key of Object.keys(requirement))
              expect(auth).toHaveProperty(key);
          }
          operations.push(method + ' ' + url + ' ' + operation.operationId);
          if (service === 'admin-api') {
            const login = url === '/api/auth/login' && method === 'post';
            if (!login)
              expect(operation.security).toContainEqual({ adminSession: [] });
            await api[method](
              url.replace(/\{[^}]+\}/g, '28c229c8-87dd-4af3-a5a5-2e482a58a0db'),
            ).expect(login ? 403 : 401);
          }
        }
      }
      if (service === 'admin-api') {
        await api
          .get('/api/posts/28c229c8-87dd-4af3-a5a5-2e482a58a0db')
          .expect(404);
        await api.get('/api/admin/auth/me').expect(404);
        await api.get('/api/brands').expect(404);
      }
      return operations.sort();
    } finally {
      await app.close();
    }
  };
  const all = await paths(AppModule, 'local');
  const user = await paths(UserApiModule, 'user-api', '/api/brands');
  const admin = await paths(AdminApiModule, 'admin-api', '/api/users/logout');
  expect(admin).toContainEqual(expect.stringMatching(/^get \/api\/auth\/me /));
  expect([...user, ...admin].sort()).toEqual(all);
});
