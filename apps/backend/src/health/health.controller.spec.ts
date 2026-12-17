import { Test } from '@nestjs/testing';
import { Database } from '../app/persistence.module';
import { HealthController } from './health.controller';
import { HealthModule } from './health.module';

it('DB 장애 중에도 생존 검사는 DB에 접근하지 않고 준비 검사만 실패한다', async () => {
  const isReady = jest
    .fn()
    .mockRejectedValueOnce(new Error('private'))
    .mockResolvedValueOnce(false)
    .mockResolvedValueOnce(true);
  const moduleRef = await Test.createTestingModule({ imports: [HealthModule] })
    .overrideProvider(Database)
    .useValue({ isReady })
    .compile();
  try {
    const controller = moduleRef.get(HealthController);
    await expect(controller.liveness()).resolves.toEqual({ status: 'ok' });
    expect(isReady).not.toHaveBeenCalled();
    for (let i = 0; i < 2; i++) {
      await expect(controller.readiness()).rejects.toMatchObject({
        status: 503,
        detail: {
          code: 'SERVICE_UNAVAILABLE',
          message: '서비스가 준비되지 않았습니다.',
        },
      });
    }
    await expect(controller.readiness()).resolves.toEqual({ status: 'ok' });
  } finally {
    await moduleRef.close();
  }
});
