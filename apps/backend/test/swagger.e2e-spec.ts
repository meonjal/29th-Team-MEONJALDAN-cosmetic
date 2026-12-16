import type { INestApplication } from '@nestjs/common';
import { SwaggerModule, type OpenAPIObject } from '@nestjs/swagger';
import request from 'supertest';
import { createApp, createOpenApiDocument } from '../src/app/create-app';

describe('Swagger 응답 예시', () => {
  let app: INestApplication;
  beforeAll(async () => {
    app = await createApp({ logger: false });
    SwaggerModule.setup('docs', app, createOpenApiDocument(app));
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });

  it('Swagger 문서에 호출 조건, 요청 예시와 모델 설명을 제공한다', async () => {
    const document = createOpenApiDocument(app);
    for (const [url, path] of Object.entries(document.paths)) {
      for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
        const operation = path[method];
        if (!operation) continue;
        expect({
          url,
          summary: operation.summary,
          description: operation.description,
        }).toEqual({
          url,
          summary: expect.stringMatching(/\S/),
          description: expect.stringMatching(/\S/),
        });
        const body = operation.requestBody;
        if (!body || '$ref' in body) continue;
        const json = body.content['application/json'];
        if (!json) continue;
        expect({
          url,
          examples: Object.values(json.examples ?? {}),
        }).toMatchObject({
          url,
          examples: expect.arrayContaining([
            expect.objectContaining({
              summary: expect.stringMatching(/\S/),
              value: expect.any(Object),
            }),
          ]),
        });
      }
    }
    const missing: string[] = [];
    for (const [name, schema] of Object.entries(
      document.components?.schemas ?? {},
    )) {
      if ('$ref' in schema) continue;
      if (!schema.description?.trim()) missing.push(name);
      for (const [key, field] of Object.entries(schema.properties ?? {})) {
        if ('$ref' in field || !field.description?.trim())
          missing.push(name + '.' + key);
      }
    }
    expect(missing).toEqual([]);
  });

  it('관리자 본인 작업 제한과 임시 비밀번호 제한을 CSRF 실패와 구분한다', async () => {
    const { body } = await request(app.getHttpServer())
      .get('/docs-json')
      .expect(200);
    const failure = (path: string, method: string) =>
      body.paths[path][method].responses['403']?.content['application/json']
        .examples;
    expect(Object.keys(failure('/api/admin/admins', 'get'))).toEqual([
      'ADMIN_PASSWORD_CHANGE_REQUIRED',
    ]);
    expect(failure('/api/admin/auth/me', 'get')).toBeUndefined();
    expect(
      Object.keys(failure('/api/admin/admins/{id}/unlock', 'post')).sort(),
    ).toEqual([
      'ADMIN_PASSWORD_CHANGE_REQUIRED',
      'ADMIN_SELF_FORBIDDEN',
      'CSRF_REJECTED',
    ]);
    expect(Object.keys(failure('/api/posts', 'post'))).toEqual([
      'CSRF_REJECTED',
    ]);
  });

  it('브라우저 쓰기 요청의 preflight는 허용된 웹 Origin만 승인한다', async () => {
    const preflight = (origin: string) =>
      request(app.getHttpServer())
        .options('/api/users/logout')
        .set('Origin', origin)
        .set('Access-Control-Request-Method', 'POST')
        .set('Access-Control-Request-Headers', 'X-CSRF-Protection');
    await preflight('http://localhost:4200')
      .expect('Access-Control-Allow-Origin', 'http://localhost:4200')
      .expect('Access-Control-Allow-Credentials', 'true')
      .expect('Access-Control-Allow-Headers', /X-CSRF-Protection/i);
    const denied = await preflight('https://untrusted.example');
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('Swagger UI에 제공하는 모든 JSON 응답에 선택 가능한 예시가 있다', async () => {
    const http = request(app.getHttpServer());
    await http
      .get('/docs')
      .expect(200)
      .expect(/swagger-ui/);
    const { body } = await http.get('/docs-json').expect(200);
    expect(body.components.securitySchemes.session).toMatchObject({
      in: 'cookie',
      name: 'cosmetic_session',
    });
    const logout = body.paths['/api/users/logout'].post;
    expect(logout.security).toContainEqual({ session: [] });
    expect(logout.parameters).toContainEqual(
      expect.objectContaining({
        in: 'header',
        name: 'X-CSRF-Protection',
        required: true,
      }),
    );
    expect(logout.responses['204'].headers['Set-Cookie']).toBeDefined();
    const document: OpenAPIObject = body;
    for (const path of Object.values(document.paths)) {
      for (const method of ['get', 'post', 'patch', 'put', 'delete'] as const) {
        const operation = path[method];
        if (!operation) continue;
        for (const [status, response] of Object.entries(operation.responses)) {
          if (!response || '$ref' in response)
            throw Error('응답을 확인할 수 없습니다.');
          if (status === '204') {
            expect(response.content).toBeUndefined();
            expect(response.description).toContain('응답 본문 없음');
            continue;
          }
          const media = response.content?.['application/json'];
          expect(media?.schema).toBeDefined();
          const examples = Object.values(media?.examples ?? {});
          expect(examples.length).toBeGreaterThan(0);
          for (const example of examples) {
            if ('$ref' in example) throw Error('예시 본문이 필요합니다.');
            expect(example.summary).toBeTruthy();
            if (Number(status) >= 400)
              expect(example.value).toEqual({
                error: expect.objectContaining({
                  code: expect.any(String),
                  message: expect.any(String),
                }),
              });
            else if (
              path === body.paths['/api/ready'] ||
              path === body.paths['/api/test']
            ) {
              expect(example.value).toHaveProperty('status', 'ok');
            } else expect(example.value).toHaveProperty('data');
          }
        }
      }
    }
    const login =
      body.paths['/api/users/social-login'].post.responses['400'].content[
        'application/json'
      ].examples;
    expect(login.SIGNUP_CONSENT_REQUIRED.value.error.fields).toHaveProperty(
      'signupConsent',
    );
    const requests =
      body.paths['/api/users/social-login'].post.requestBody.content[
        'application/json'
      ].examples;
    expect(requests.signup.value.signupConsent).toMatchObject({
      termsAccepted: true,
      privacyAccepted: true,
    });
    expect(requests.returning.value).not.toHaveProperty('signupConsent');
    expect(login.invalid_idToken.value.error.fields).toHaveProperty('idToken');
    expect(login.SOCIAL_LOGIN_INVALID.value.error.code).toBe(
      'SOCIAL_LOGIN_INVALID',
    );

    const cases = [
      ['/api/health', '200', 'success', '/api/health'],
      [
        '/api/users/me/profile',
        '401',
        'USER_UNAUTHORIZED',
        '/api/users/me/profile',
      ],
    ];
    for (const [path, status, key, url] of cases) {
      const actual = await http.get(url).expect(Number(status));
      expect(
        body.paths[path].get.responses[status].content['application/json']
          .examples[key].value,
      ).toEqual(actual.body);
    }
  });
});
