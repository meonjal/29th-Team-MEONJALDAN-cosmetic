import { Logger } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { writeFileSync } from 'node:fs';
import {
  createApp,
  createOpenApiDocument,
  GLOBAL_PREFIX,
} from './app/create-app';

/**
 * OPENAPI_OUTPUT이 있으면 서버를 띄우지 않고 OpenAPI 명세만 파일로 쓴다.
 * `nx run backend:openapi`가 이 경로를 사용한다.
 */
async function writeOpenApi(outputPath: string) {
  const app = await createApp({ logger: false });
  const document = createOpenApiDocument(app);
  writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
  Logger.log(`OpenAPI 명세를 ${outputPath}에 저장했습니다.`);
}

async function bootstrap() {
  const app = await createApp();
  app.enableShutdownHooks();
  SwaggerModule.setup('docs', app, createOpenApiDocument(app));

  const port = process.env.PORT || 3000;
  await app.listen(port);
  // Nx가 서버 준비 완료를 기다릴 때 사용한다.
  if (process.env.NX_READY_SIGNAL_SOCKET) {
    try {
      const load = new Function('s', 'return import(s)') as (
        s: string,
      ) => Promise<{ emitReadySignal(server: unknown): boolean }>;
      (await load('@nx/js/ready-signal')).emitReadySignal(app.getHttpServer());
    } catch {
      // @nx/js가 없으면 무시한다.
    }
  }
  Logger.log(
    `API 서버를 시작했습니다. http://localhost:${port}/${GLOBAL_PREFIX}`,
  );
  Logger.log(`Swagger 문서를 열 수 있습니다. http://localhost:${port}/docs`);
}

const openApiOutput = process.env.OPENAPI_OUTPUT;
if (openApiOutput) {
  void writeOpenApi(openApiOutput);
} else {
  void bootstrap();
}
