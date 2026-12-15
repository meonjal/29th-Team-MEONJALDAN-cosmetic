import { Sample } from './sample';

describe('Sample', () => {
  it('등록한 값과 식별자를 복원한다', () => {
    const props = { id: 'sample-id', name: '토너' };
    const sample = Sample.register(props);
    props.name = '변경';
    expect(sample.name).toBe('토너');
    expect(Sample.reconstitute(sample)).toEqual(sample);
  });

  it('이름이 비어 있는 상태로 생성하거나 복원할 수 없다', () => {
    const props = { id: 'sample-id', name: '  ' };
    expect(() => Sample.register(props)).toThrow();
    expect(() => Sample.reconstitute(props)).toThrow();
  });
});
