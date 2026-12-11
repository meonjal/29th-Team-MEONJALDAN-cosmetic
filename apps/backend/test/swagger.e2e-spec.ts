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

  it('Swagger UI에 제공하는 모든 JSON 응답에 선택 가능한 예시가 있다', async () => {
    const http = request(app.getHttpServer());
    await http
      .get('/docs')
      .expect(200)
      .expect(/swagger-ui/);
    const { body } = await http.get('/docs-json').expect(200);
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
            else expect(example.value).toHaveProperty('data');
          }
        }
      }
    }
    const login =
      body.paths['/api/users/social-login'].post.responses['400'].content[
        'application/json'
      ].examples;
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
