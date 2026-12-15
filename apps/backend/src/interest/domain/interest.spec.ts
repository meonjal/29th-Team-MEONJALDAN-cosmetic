import { Interest, InvalidInterest } from './interest';

describe('관심사 마스터', () => {
  it('표시 이름의 공백을 정리하고 정렬 순서를 보존한다', () => {
    const item = Interest.register({ id: 'id', name: ' 립 ', sortOrder: 1 });
    expect(item.name).toBe('립');
    expect(item.sortOrder).toBe(1);
  });

  it('잘못된 수정으로 일부 필드만 바뀌지 않는다', () => {
    const item = Interest.reconstitute({ id: 'id', name: '립', sortOrder: 1 });
    expect(() => item.revise({ name: '아이', sortOrder: -1 })).toThrow(
      InvalidInterest,
    );
    expect(item.name).toBe('립');
  });
});
