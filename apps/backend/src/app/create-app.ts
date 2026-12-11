import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, OpenAPIObject, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';

export const GLOBAL_PREFIX = 'api';

/**
 * 서버 실행, OpenAPI 생성, E2E 테스트가 같은 설정을 쓰도록 앱 생성을 한곳에 둔다.
 */
export async function createApp(
  options: { logger?: false } = {},
): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule, options);
  app.setGlobalPrefix(GLOBAL_PREFIX);
  return app;
}

export function createOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Cosmetic API')
    .setVersion('0.0.1')
    .build();
  // operationId를 메서드 이름으로 둬서 생성되는 훅 이름을 짧게 유지한다. (예: useGetHealth)
  return SwaggerModule.createDocument(app, config, {
    operationIdFactory: (_controllerKey, methodKey) => methodKey,
  });
}
