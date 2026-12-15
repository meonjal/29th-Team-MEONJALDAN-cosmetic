import { HealthController } from './health.controller';

describe('HealthController', () => {
  it('상태가 ok인 응답을 돌려준다', () => {
    expect(new HealthController().getHealth()).toEqual({
      data: { status: 'ok' },
    });
  });
});
