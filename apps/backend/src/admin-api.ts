import { NestFactory } from '@nestjs/core';
import { AdminApiModule } from './app/admin-api.module';
import { bootstrap } from './app/bootstrap';
import { AdminAuthUseCase } from './admin-auth/application';
import { AdminError } from './admin/application';

async function run() {
  const [command, loginId, name] = process.argv.slice(2);
  if (!command) return bootstrap(AdminApiModule, 'admin-api');
  if (
    !loginId ||
    !['admin:create', 'admin:unlock'].includes(command) ||
    (command === 'admin:create' && !name)
  )
    throw Error('usage');
  const app = await NestFactory.createApplicationContext(AdminApiModule, {
    logger: false,
  });
  try {
    const auth = app.get(AdminAuthUseCase);
    if (command === 'admin:create') {
      const result = await auth.create(null, loginId, name);
      process.stdout.write(result.temporaryPassword + '\n');
    } else await auth.recover(loginId);
  } finally {
    await app.close();
  }
}
void run().catch((error) => {
  console.error(
    error instanceof AdminError
      ? error.message
      : '관리자 실행 실패. DB 설정 및 명령을 확인하세요.',
  );
  process.exitCode = 1;
});
