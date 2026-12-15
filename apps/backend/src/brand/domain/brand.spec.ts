import { Brand, InvalidBrand } from './brand';

describe('브랜드 마스터', () => {
  it('표시 이름의 공백을 정리하고 정렬 순서를 보존한다', () => {
    const item = Brand.register({ id: 'id', name: ' 피치룸 ', sortOrder: 1 });
    expect(item.name).toBe('피치룸');
    expect(item.sortOrder).toBe(1);
  });

  it('잘못된 수정으로 일부 필드만 바뀌지 않는다', () => {
    const item = Brand.reconstitute({ id: 'id', name: '피치룸', sortOrder: 1 });
    expect(() => item.revise({ name: '온결', sortOrder: -1 })).toThrow(
      InvalidBrand,
    );
    expect(item.name).toBe('피치룸');
  });
});
