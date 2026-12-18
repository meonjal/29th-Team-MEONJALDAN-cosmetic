import type { INestApplication } from '@nestjs/common';
import {
  PostgreSqlContainer,
  type StartedPostgreSqlContainer,
} from '@testcontainers/postgresql';
import request from 'supertest';
import { AdminApiModule } from '../src/app/admin-api.module';
import { createModuleApp } from '../src/app/http-app';
import { Database } from '../src/app/persistence.module';
import { AdminAuthUseCase } from '../src/admin-auth/application';
import { postgresEnv, testDatabase } from './test-database';
import { adminFixture, loginAdminFixture, csrf } from './admin-fixture';

describe('관리자 세션 인증', () => {
  const env = process.env;
  let pg: StartedPostgreSqlContainer;
  let app: INestApplication;
  let db: ReturnType<typeof testDatabase>;
  let operator: Awaited<ReturnType<typeof adminFixture>>;
  const http = () => request(app.getHttpServer());
  const accounts = '/api/admins',
    auth = '/api/auth';
  const login = (loginId: string, password: string) =>
    http()
      .post(auth + '/login')
      .set(csrf)
      .send({ loginId, password });
  beforeAll(async () => {
    pg = await new PostgreSqlContainer('postgres:17-alpine').start();
    process.env = { ...env, ...postgresEnv(pg) };
    app = await createModuleApp(AdminApiModule, { logger: false });
    await app.init();
    db = testDatabase(app.get(Database));
    await db.migrate();
    operator = await adminFixture(app);
  }, 120000);
  afterAll(async () => {
    process.env = env;
    await app?.close();
    await pg?.stop();
  }, 30000);
  it('로그인 쿠키로 인증과 계정 경로에 접근하고 로그아웃하면 만료된다', async () => {
    const browser = request.agent(app.getHttpServer());
    const { loginId, password } = await adminFixture(app);
    await browser
      .post(auth + '/login')
      .set(csrf)
      .send({ loginId, password })
      .expect(200);
    await browser.get(auth + '/me').expect(200);
    await browser.get(accounts).expect(200);
    const response = await browser
      .post(auth + '/logout')
      .set(csrf)
      .expect(204);
    expect(response.headers['set-cookie'][1]).toContain(
      'cosmetic_admin_session=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0',
    );
    await browser.get(accounts).expect(401);
  });
  it('임시 비밀번호 변경 전 업무 차단, 10자 허용, 이전 세션 폐기', async () => {
    const {
      body: { data },
    } = await http()
      .post(accounts)
      .set(operator.headers)
      .send({ loginId: 'First', name: '테스트' })
      .expect(201);
    expect(data.admin.passwordHash).toBeUndefined();
    await http()
      .post(accounts)
      .set(operator.headers)
      .send({ loginId: 'first', name: '중복' })
      .expect(409);
    const headers = await loginAdminFixture(
      app,
      'FIRST',
      data.temporaryPassword,
    );
    await http().get(accounts).set(headers).expect(403);
    await http()
      .get(auth + '/me')
      .set(headers)
      .expect(200);
    const change = (newPassword: string) =>
      http()
        .patch(auth + '/password')
        .set(headers)
        .send({ currentPassword: data.temporaryPassword, newPassword });
    await change('abcde3421').expect(400);
    await change('1234567890').expect(400);
    await change('Citrus23!!').expect(204);
    await http()
      .get(auth + '/me')
      .set(headers)
      .expect(401);
    await login('first', 'Citrus23!!').expect(200);
  });
  it('동시 5회 실패도 커밋되며 다른 관리자만 수동 해제한다', async () => {
    const other = await adminFixture(app);
    const path = accounts + '/' + other.id;
    const unknown = await login('unknown', 'wrong').expect(401);
    await Promise.all(
      Array.from({ length: 5 }, () =>
        login(other.loginId, 'wrong').expect(401, unknown.body),
      ),
    );
    await login(other.loginId, other.password).expect(401, unknown.body);
    const detail = await http().get(path).set(operator.headers).expect(200);
    expect(detail.body.data).toMatchObject({
      status: 'LOCKED',
      failedLoginCount: 5,
    });
    await http().get(accounts).set(other.headers).expect(401);
    await http()
      .post(path + '/unlock')
      .set(operator.headers)
      .expect(200);
    await login(other.loginId, other.password).expect(200);
    const history = await http()
      .get(path + '/login-histories')
      .set(operator.headers)
      .expect(200);
    expect(history.body.data).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ result: 'LOCK_TRIGGERED' }),
        expect.objectContaining({ result: 'UNLOCK', actorId: operator.id }),
      ]),
    );
  }, 30000);
  it('자기 정지, 자기 초기화, 구 API 키를 거부하고 계정 정지와 초기화 시 세션을 해제한다', async () => {
    await http()
      .get(accounts)
      .set('X-Admin-Api-Key', 'a'.repeat(64))
      .expect(401);
    for (const action of ['disable', 'unlock', 'reset-password'])
      await http()
        .post(accounts + '/' + operator.id.toUpperCase() + '/' + action)
        .set(operator.headers)
        .expect(403);
    const other = await adminFixture(app);
    const action = (command: string) =>
      http()
        .post(accounts + '/' + other.id + '/' + command)
        .set(operator.headers);
    await action('disable').expect(200);
    await action('unlock').expect(409);
    await login(other.loginId, other.password).expect(401);
    await action('enable').expect(200);
    await http().get(accounts).set(other.headers).expect(401);
    const headers = await loginAdminFixture(app, other.loginId, other.password);
    const {
      body: { data },
    } = await action('reset-password').expect(200);
    await http().get(accounts).set(headers).expect(401);
    await login(other.loginId, other.password).expect(401);
    await login(other.loginId, data.temporaryPassword).expect(200);
  });
  it('전체 로그아웃, 미활동 만료와 운영 복구', async () => {
    const other = await adminFixture(app);
    const extra = await loginAdminFixture(app, other.loginId, other.password);
    await http()
      .post(auth + '/logout-all')
      .set(extra)
      .expect(204);
    await http().get(accounts).set(other.headers).expect(401);
    const active = await loginAdminFixture(app, other.loginId, other.password);
    await db.query(
      "UPDATE admin_sessions SET last_accessed_at=now()-interval '31 minutes' WHERE admin_id=$1",
      [other.id],
    );
    await http().get(accounts).set(active).expect(401);
    await db.query(
      "UPDATE admins SET status='LOCKED',failed_login_count=5 WHERE id=$1",
      [other.id],
    );
    await app.get(AdminAuthUseCase).recover(other.loginId);
    expect(
      (
        await db.query(
          'select status,failed_login_count from admins where id=$1',
          [other.id],
        )
      )[0],
    ).toEqual({ status: 'ACTIVE', failed_login_count: 0 });
  });

  it('로그아웃은 해당 세션만 폐기하고 절대 만료된 세션은 거절한다', async () => {
    const other = await adminFixture(app);
    const extra = await loginAdminFixture(app, other.loginId, other.password);
    await http()
      .post(auth + '/logout')
      .set(extra)
      .expect(204);
    await http().get(accounts).set(extra).expect(401);
    await http().get(accounts).set(other.headers).expect(200);
    await db.query(
      "UPDATE admin_sessions SET expires_at=now()-interval '1 second' WHERE admin_id=$1",
      [other.id],
    );
    await http().get(accounts).set(other.headers).expect(401);
  });
  it('CSRF 거절은 세션을 연장하지 않는다', async () => {
    const other = await adminFixture(app);
    const [before] = await db.query(
      "UPDATE admin_sessions SET last_accessed_at=now()-interval '20 minutes' WHERE admin_id=$1 AND revoked_at IS NULL RETURNING last_accessed_at",
      [other.id],
    );
    await http()
      .post(auth + '/logout')
      .set('Cookie', other.headers.Cookie)
      .expect(403);
    const [after] = await db.query(
      'SELECT last_accessed_at FROM admin_sessions WHERE admin_id=$1 AND revoked_at IS NULL',
      [other.id],
    );
    expect(after.last_accessed_at).toEqual(before.last_accessed_at);
  });
  it('4분 후 활동하면 그 요청부터 30분까지 유효하며 절대 만료는 연장하지 않는다', async () => {
    const other = await adminFixture(app);
    const get = () =>
      http()
        .get(auth + '/me')
        .set(other.headers);
    const [before] = await db.query(
      "UPDATE admin_sessions SET last_accessed_at=now()-interval '4 minutes' WHERE admin_id=$1 AND revoked_at IS NULL RETURNING expires_at",
      [other.id],
    );
    await get().expect(200);
    const [after] = await db.query(
      "UPDATE admin_sessions SET last_accessed_at=last_accessed_at-interval '27 minutes' WHERE admin_id=$1 AND revoked_at IS NULL RETURNING expires_at",
      [other.id],
    );
    expect(after.expires_at).toEqual(before.expires_at);
    await get().expect(200);
    await db.query(
      "UPDATE admin_sessions SET last_accessed_at=now()-interval '30 minutes' WHERE admin_id=$1",
      [other.id],
    );
    await get().expect(401);
  });
  it('잠금 중 비밀번호를 초기화해도 별도 해제 전까지 로그인과 업무 접근을 거절한다', async () => {
    const other = await adminFixture(app);
    const path = accounts + '/' + other.id;
    const action = (name: string) =>
      http()
        .post(path + '/' + name)
        .set(operator.headers);
    for (let i = 0; i < 5; i++) await login(other.loginId, 'wrong').expect(401);
    const {
      body: { data },
    } = await action('reset-password').expect(200);
    const account = await http().get(path).set(operator.headers).expect(200);
    expect(account.body.data).toMatchObject({
      status: 'LOCKED',
      failedLoginCount: 5,
      mustChangePassword: true,
    });
    await login(other.loginId, data.temporaryPassword).expect(401);
    await action('unlock').expect(200);
    await login(other.loginId, other.password).expect(401);
    const headers = await loginAdminFixture(
      app,
      other.loginId,
      data.temporaryPassword,
    );
    await http().get(accounts).set(headers).expect(403);
    await action('disable').expect(200);
    await action('reset-password').expect(200);
    expect(
      (await http().get(path).set(operator.headers)).body.data.status,
    ).toBe('DISABLED');
  }, 30000);
  it('같은 프록시에서도 관리자별로 요청을 제한하고 CSRF를 확인한다', async () => {
    const attempt = (loginId: string) =>
      http()
        .post(auth + '/login')
        .set(csrf)
        .send({ loginId });
    await http()
      .post(auth + '/login')
      .send({})
      .expect(403);
    for (let i = 0; i < 40; i++) await attempt('qa_limit').expect(400);
    await attempt(' QA_LIMIT ').expect(429);
    await attempt('qa_limit').set('X-Forwarded-For', '192.0.2.10').expect(429);
    await login(operator.loginId, operator.password).expect(200);
  });
});
