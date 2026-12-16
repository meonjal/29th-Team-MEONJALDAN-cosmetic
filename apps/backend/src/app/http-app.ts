import { responseExamples } from './http/response-examples';
import { requestValidationPipe } from './http/validation';
import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { ApiErrorDetail, HttpErrorFilter } from './http/error-response';
import { requestLog } from './http/request-log';
import type { Type } from '@nestjs/common';

export const GLOBAL_PREFIX = 'api';

/**
 * 서버 실행, OpenAPI 생성, E2E 테스트가 같은 설정을 쓰도록 앱 생성을 한곳에 둔다.
 */
export async function createModuleApp(
  root: Type<unknown>,
  options: { logger?: false } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(root, options);
  const origins =
    process.env.WEB_ORIGINS?.trim() ||
    (process.env.NODE_ENV === 'production'
      ? ''
      : 'http://localhost:4200,http://localhost:4300');
  app.enableCors({
    origin: origins
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
    allowedHeaders: ['Content-Type', 'X-CSRF-Protection'],
  });
  app.use(requestLog);
  app.useGlobalPipes(requestValidationPipe());
  app.useGlobalFilters(new HttpErrorFilter());
  app.setGlobalPrefix(GLOBAL_PREFIX);
  return app;
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Cosmetic API')
    .addCookieAuth(
      'cosmetic_session',
      { type: 'apiKey', in: 'cookie' },
      'session',
    )
    .addCookieAuth(
      'cosmetic_admin_session',
      { type: 'apiKey', in: 'cookie' },
      'adminSession',
    )
    .setVersion('0.0.1')
    .build();
  // operationId를 메서드 이름으로 둬서 생성되는 훅 이름을 짧게 유지한다. (예: useGetHealth)
  const document = SwaggerModule.createDocument(app, config, {
    extraModels: [ApiErrorDetail],
    operationIdFactory: (_controllerKey, methodKey) => methodKey,
  });
  document.components ??= {};
  document.components.schemas ??= {};
  document.components.schemas.ApiFailureBody = {
    type: 'object',
    required: ['error'],
    properties: { error: { $ref: '#/components/schemas/ApiErrorDetail' } },
  };
  for (const [url, path] of Object.entries(document.paths)) {
    for (const method of [
      'get',
      'post',
      'put',
      'patch',
      'delete',
      'head',
      'options',
      'trace',
    ] as const) {
      const operation = path[method];
      if (!operation?.responses) continue;
      if (url.startsWith('/api/admin/')) {
        operation.responses['401'] ??= { description: '관리자 인증 실패' };
        if (
          url === '/api/admin/auth/login' ||
          url === '/api/admin/auth/password'
        ) {
          operation.responses['429'] = { description: '인증 요청 한도 초과' };
        }
        if (method !== 'get') {
          operation.parameters ??= [];
          operation.parameters.push({
            in: 'header',
            name: 'X-CSRF-Protection',
            required: true,
            schema: { type: 'string', enum: ['1'], default: '1' },
          });
          operation.responses['403'] ??= {
            description: '요청 권한 또는 CSRF 확인 실패',
          };
        }
      }
      operation.responses['500'] ??= { description: '서버 내부 오류' };
      for (const [status, response] of Object.entries(operation.responses)) {
        if (!response || '$ref' in response) continue;
        response.headers = {
          ...response.headers,
          'X-Request-Id': { schema: { type: 'string', format: 'uuid' } },
        };
        if (Number(status) >= 400)
          response.content = {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiFailureBody' },
            },
          };
        const media = response.content?.['application/json'];
        if (media && operation.operationId)
          media.examples = responseExamples(operation.operationId, status);
        if (status === '204') response.description += ' (응답 본문 없음)';
      }
    }
  }
  return document;
}
