import { AppModule } from './app.module';
import { createModuleApp } from './http-app';
export { createOpenApiDocument } from './http-app';

export function createApp(options: { logger?: false } = {}) {
  return createModuleApp(AppModule, options);
}
