import { Test } from '@nestjs/testing';
import { GetSampleCommand, SampleNotFound, SampleUseCase } from './index';
import { SampleQueryPort } from './outbound/sample-query.port';
import { SampleService } from './sample.service';
import { SampleTx } from './sample.tx';

describe('SampleService 조회', () => {
  const command = new GetSampleCommand('00000000-0000-4000-8000-000000000000');

  async function createService(queries: SampleQueryPort) {
    const module = await Test.createTestingModule({
      providers: [
        { provide: SampleUseCase, useClass: SampleService },
        { provide: SampleQueryPort, useValue: queries },
        { provide: SampleTx, useValue: {} },
      ],
    }).compile();
    return module.get(SampleUseCase);
  }

  it('조회 결과가 없으면 업무 오류로 변환한다', async () => {
    const service = await createService({ findById: async () => null });
    await expect(service.get(command)).rejects.toThrow(SampleNotFound);
  });

  it('조회 장애는 그대로 전파한다', async () => {
    const failure = new Error('조회 실패');
    const service = await createService({
      findById: async () => {
        throw failure;
      },
    });
    await expect(service.get(command)).rejects.toBe(failure);
  });
});
