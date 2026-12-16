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
      if (root === AdminApiModule)
        await request(app.getHttpServer()).post('/api/posts').expect(404);
      return Object.keys(createOpenApiDocument(app).paths).sort();
    } finally {
      await app.close();
    }
  };
  const all = await paths(AppModule);
  const common = ['/api/test', '/api/health', '/api/ready'];
  expect(await paths(UserApiModule, '/api/admin/brands')).toEqual(
    all.filter((p) => !p.startsWith('/api/admin/')),
  );
  expect(await paths(AdminApiModule, '/api/users/logout')).toEqual(
    all.filter((p) => p.startsWith('/api/admin/') || common.includes(p)),
  );
});
