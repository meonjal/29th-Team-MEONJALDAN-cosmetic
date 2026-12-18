import { Logger, type Type } from '@nestjs/common';
import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  createModuleApp,
  setupSwagger,
  type ApiService,
  GLOBAL_PREFIX,
} from './http-app';
export async function bootstrap(root: Type<unknown>, service: ApiService) {
  const app = await createModuleApp(root);
  const revision = process.env.BUILD_REVISION;
  app
    .getHttpAdapter()
    .getInstance()
    .use((_req: IncomingMessage, res: ServerResponse, next: () => void) => {
      res.setHeader('X-Cosmetic-Service', service);
      if (revision && /^[a-f0-9]{40}$/.test(revision)) {
        res.setHeader('X-Cosmetic-Revision', revision);
      }
      next();
    });
  app.enableShutdownHooks();
  setupSwagger(app, service);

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
