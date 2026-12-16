import { randomBytes } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AdminAuthUseCase } from '../src/admin-auth/application';
export const csrf = { 'X-CSRF-Protection': '1' };
export async function loginAdminFixture(
  app: INestApplication,
  loginId: string,
  password: string,
) {
  const response = await request(app.getHttpServer())
    .post('/api/admin/auth/login')
    .set(csrf)
    .send({ loginId, password })
    .expect(200);
  return {
    ...csrf,
    Cookie: String(response.headers['set-cookie'][0]).split(';')[0],
  };
}
export async function adminFixture(app: INestApplication) {
  const loginId = randomBytes(10).toString('hex');
  const { temporaryPassword, admin } = await app
    .get(AdminAuthUseCase)
    .create(null, loginId, '운영자');
  const password = randomBytes(16).toString('hex');
  const initial = await loginAdminFixture(app, loginId, temporaryPassword);
  await request(app.getHttpServer())
    .patch('/api/admin/auth/password')
    .set(initial)
    .send({ currentPassword: temporaryPassword, newPassword: password })
    .expect(204);
  return {
    headers: await loginAdminFixture(app, loginId, password),
    id: admin.id,
    loginId,
    password,
  };
}
