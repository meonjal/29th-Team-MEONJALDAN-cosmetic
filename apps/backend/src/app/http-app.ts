import { AlertLogger } from '../notification/infra-external/alert.logger';
import { requestExamples } from './http/request-examples';
import { adminErrorStatuses, responseExamples } from './http/response-examples';
import { requestValidationPipe } from './http/validation';
import { ConsoleLogger, INestApplication } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { ApiErrorDetail, HttpErrorFilter } from './http/error-response';
import { requestLog } from './http/request-log';
import { ErrorShipper } from './logging/error-shipper';
import { LogShipper } from './logging/log-shipper';
import { ShippingLogger } from './logging/shipping-logger';
import type { Type } from '@nestjs/common';

export const GLOBAL_PREFIX = 'api';

/**
 * 서버 실행, OpenAPI 생성, E2E 테스트가 같은 설정을 쓰도록 앱 생성을 한곳에 둔다.
 */
export async function createModuleApp(
  root: Type<unknown>,
  options: { logger?: false } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(root, options);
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
  const alerts =
    options.logger !== false &&
    process.env.SLACK_NOTIFICATION_BOT_TOKEN?.trim() &&
    process.env.SLACK_ALERT_CHANNEL_ID?.trim()
      ? app.get(AlertLogger)
      : undefined;
  const logs = app.get(LogShipper);
  const errors = app.get(ErrorShipper);
  const shipping =
    options.logger !== false && (logs.enabled || errors.enabled)
      ? new ShippingLogger(alerts ?? new ConsoleLogger(), logs, errors)
      : undefined;
  const logger = shipping ?? alerts;
  if (logger) app.useLogger(logger);
  if (shipping) app.use(shipping.trackRequest);
  if (alerts) app.use(alerts.observeHttp);
  // 500개 옵션에 이름과 기존 ID를 모두 보내면 기본 100KiB를 넘는다.
  app.useBodyParser('json', {
    limit: '1mb',
    type: (req: import('node:http').IncomingMessage) => {
      const path = req.url?.split('?')[0] ?? '';
      const productWrite =
        (req.method === 'POST' && /^\/api\/products\/?$/.test(path)) ||
        (req.method === 'PATCH' &&
          /^\/api\/products\/[a-f0-9-]{36}\/?$/i.test(path));
      return (
        productWrite &&
        req.headers['content-type']?.split(';')[0].trim().toLowerCase() ===
          'application/json'
      );
    },
  });
  app.useBodyParser('json');
  app.useGlobalPipes(requestValidationPipe());
  app.useGlobalFilters(
    new HttpErrorFilter((error) => {
      alerts?.captureException(error);
      shipping?.captureException(error);
    }),
  );
  app.setGlobalPrefix(GLOBAL_PREFIX, {
    exclude: ['health/liveness', 'health/readiness'],
  });
  return app;
}

const pathTargets: Record<string, string> = {
  admins: '관리자',
  'admin-brands': '브랜드',
  'admin-interests': '관심사',
};
const errorGuidance: Record<string, string> = {
  400: '입력 형식 또는 업무 규칙을 확인하고 오류가 있는 필드를 수정하세요.',
  401: '인증 정보가 유효하지 않습니다. 로그인 입력이나 세션 만료 여부를 확인하세요.',
  403: '요청 권한 또는 필수 조건을 확인하세요. 오류 코드에 따라 헤더나 계정 상태를 확인하세요.',
  404: '사용 가능한 대상을 찾지 못했습니다. ID와 접근 가능한 항목을 다시 확인하세요.',
  409: '현재 상태와 충돌합니다. 중복 여부와 최신 상태를 확인한 뒤 요청을 수정하세요.',
  429: '요청 한도에 도달했습니다. 잠시 후 다시 시도하세요.',
  500: '서버 처리 오류입니다. 변경 요청은 결과를 확인한 뒤 재시도하세요.',
  503: 'DB 또는 외부 의존 서비스를 사용할 수 없습니다. 잠시 후 다시 시도하세요.',
};
const swaggerProfiles = {
  local: {
    title: 'Cosmetic API',
    introduction:
      '사용자와 관리자는 각각 별도의 HttpOnly 세션 쿠키를 사용합니다.',
  },
  'user-api': {
    title: 'Cosmetic User API',
    introduction:
      '회원 프로필, 게시글, 댓글 등 일반 사용자용 API입니다. 로그인하면 브라우저가 HttpOnly 쿠키 cosmetic_session을 사용합니다.',
  },
  'admin-api': {
    title: 'Cosmetic Admin API',
    introduction:
      '관리자 계정, 브랜드, 상품 등을 관리하는 관리자 전용 API입니다. 관리자 로그인 후 브라우저가 /api 경로에서 HttpOnly 쿠키 cosmetic_admin_session을 사용합니다.',
  },
};
export type ApiService = keyof typeof swaggerProfiles;

export function setupSwagger(app: INestApplication, service: ApiService) {
  const document = createOpenApiDocument(app, service);
  SwaggerModule.setup('docs', app, document, {
    customSiteTitle: document.info.title,
  });
}

export function createOpenApiDocument(
  app: INestApplication,
  service: ApiService,
): OpenAPIObject {
  const { title, introduction } = swaggerProfiles[service];
  const builder = new DocumentBuilder()
    .setTitle(title)
    .setDescription(
      [
        introduction +
          ' 브라우저에서 다른 출처로 호출할 때는 허용된 출처에서 credentials를 include로 설정하세요.',
        '변경 요청에는 X-CSRF-Protection 헤더를 1로 설정하세요. 스토리지 PUT은 서명 URL에 파일 본문과 발급 시 선언한 Content-Type을 전송하고 서비스 쿠키는 보내지 마세요.',
        '예시의 ID, 파일 키, 토큰, 비밀번호는 실제 발급값으로 교체하세요. 오류는 error.code로 분기하고 입력 위치는 error.fields에서 확인하세요. 장애 문의 시 X-Request-Id를 전달하세요.',
      ].join('\n\n'),
    );
  if (service !== 'admin-api') {
    builder.addCookieAuth(
      'cosmetic_session',
      {
        type: 'apiKey',
        in: 'cookie',
        description:
          '회원 로그인 성공 시 발급하는 cosmetic_session 쿠키입니다.',
      },
      'session',
    );
  }
  if (service !== 'user-api') {
    builder.addCookieAuth(
      'cosmetic_admin_session',
      {
        type: 'apiKey',
        in: 'cookie',
        description:
          '관리자 전용 cosmetic_admin_session 쿠키입니다. 30분 미사용 또는 발급 후 8시간 경과 시 만료됩니다.',
      },
      'adminSession',
    );
  }
  const config = builder.setVersion('0.0.1').build();
  // operationId를 메서드 이름으로 둬서 생성되는 훅 이름을 짧게 유지한다. (예: useGetHealth)
  const document = SwaggerModule.createDocument(app, config, {
    extraModels: [ApiErrorDetail],
    operationIdFactory: (_controllerKey, methodKey) => methodKey,
  });
  document.components ??= {};
  document.components.schemas ??= {};
  const productType = document.components.schemas.ProductType;
  if (productType && !('$ref' in productType))
    productType.description =
      '상품 분류 종류입니다. COSMETIC은 화장품, DEVICE는 뷰티 기기입니다.';
  document.components.schemas.ApiFailureBody = {
    description: '요청 실패 시 HTTP 상태와 함께 반환되는 공통 오류 본문입니다.',
    type: 'object',
    required: ['error'],
    properties: {
      error: {
        description: '오류 코드와 입력 수정 안내입니다.',
        allOf: [{ $ref: '#/components/schemas/ApiErrorDetail' }],
      },
    },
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
      const id = operation.operationId ?? '';
      const body = operation.requestBody;
      if (body && !('$ref' in body)) {
        const json = body.content['application/json'];
        if (json && requestExamples[id]) json.examples = requestExamples[id];
      }
      const admin =
        id === 'loginAdmin' ||
        operation.security?.some((scheme) => 'adminSession' in scheme) === true;
      const setupRequired = admin && !url.startsWith('/api/auth/');
      if (admin) {
        if (setupRequired && method === 'get')
          operation.responses['403'] ??= {
            description: '임시 비밀번호 변경 후 다시 요청하세요.',
          };
        if (url.startsWith('/api/auth/') || url.startsWith('/api/admins')) {
          operation.responses['503'] ??= { description: 'DB 연결 불가' };
          for (const status of adminErrorStatuses(id))
            operation.responses[status] ??= { description: '' };
        }
        operation.responses['401'] ??= { description: '관리자 인증 실패' };
        if (url === '/api/auth/login' || url === '/api/auth/password') {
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
      const csrf =
        operation.parameters?.some(
          (p) => !('$ref' in p) && p.name === 'X-CSRF-Protection',
        ) ?? false;
      for (const param of operation.parameters ?? []) {
        if ('$ref' in param) continue;
        if (param.name === 'X-CSRF-Protection')
          param.description = '변경 요청을 보낼 때 문자열 1을 전달하세요.';
        if (param.in !== 'path') continue;
        const target = pathTargets[operation.tags?.[0] ?? ''];
        if (param.name === 'uploadId' || (param.name === 'id' && target)) {
          param.description ??=
            param.name === 'uploadId'
              ? '업로드 URL 발급 응답의 data.uploadId입니다.'
              : '대상 ' + target + '의 ID입니다.';
          param.schema ??= { type: 'string' };
          if (!('$ref' in param.schema)) param.schema.format ??= 'uuid';
        }
      }
      for (const [status, response] of Object.entries(operation.responses)) {
        if (!response || '$ref' in response) continue;
        response.headers = {
          ...response.headers,
          'X-Request-Id': {
            description: '문제 발생 시 서버 요청을 추적하기 위한 ID입니다.',
            schema: { type: 'string', format: 'uuid' },
          },
        };
        if (Number(status) >= 400)
          response.content = {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiFailureBody' },
            },
          };
        const media = response.content?.['application/json'];
        if (media && id)
          media.examples = responseExamples(id, status, csrf, setupRequired);
        const cookie = response.headers['Set-Cookie'];
        if (cookie && !('$ref' in cookie))
          cookie.description =
            status === '204'
              ? '현재 브라우저의 세션 쿠키를 만료시킵니다.'
              : 'HttpOnly 세션 쿠키를 발급합니다. 운영 환경에서는 Secure가 적용됩니다.';
        if (Number(status) < 400) {
          response.description ||= operation.summary + ' 성공';
          if (status === '204') response.description += ' (응답 본문 없음)';
        } else {
          const guidance = errorGuidance[status];
          if (guidance)
            response.description = [response.description, guidance]
              .filter(Boolean)
              .join(' — ');
        }
      }
    }
  }
  return document;
}
