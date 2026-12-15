import { RegisterSampleCommand } from './register-sample.dto';
import { InvalidSampleInput } from '../sample.errors';

it('등록 전에 이름의 앞뒤 공백을 제거한다', () => {
  expect(new RegisterSampleCommand('  토너  ').name).toBe('토너');
});

it.each(['   ', '가'.repeat(101)])(
  '허용 범위를 벗어난 이름을 거절한다',
  (name) => {
    expect(() => new RegisterSampleCommand(name)).toThrow(InvalidSampleInput);
  },
);
