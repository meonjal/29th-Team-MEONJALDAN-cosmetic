import { Logger } from '@nestjs/common';
import { AppModule } from './app/app.module';
import { bootstrap } from './app/bootstrap';
import { writeFileSync } from 'node:fs';
import { createApp, createOpenApiDocument } from './app/create-app';

/**
 * OPENAPI_OUTPUT이 있으면 서버를 띄우지 않고 OpenAPI 명세만 파일로 쓴다.
 * `nx run backend:openapi`가 이 경로를 사용한다.
 */
async function writeOpenApi(outputPath: string) {
  const app = await createApp({ logger: false });
  const document = createOpenApiDocument(app, 'local');
  writeFileSync(outputPath, `${JSON.stringify(document, null, 2)}\n`);
  await app.close();
  Logger.log(`OpenAPI 명세를 ${outputPath}에 저장했습니다.`);
}

const openApiOutput = process.env.OPENAPI_OUTPUT;
if (openApiOutput) {
  void writeOpenApi(openApiOutput);
} else {
  void bootstrap(AppModule, 'local');
}
