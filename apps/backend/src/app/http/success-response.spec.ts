import { cursorPage } from './success-response';

describe('커서 응답', () => {
  it('다음 행이 있을 때만 마지막 반환 행의 커서를 제공한다', () => {
    expect(cursorPage(['a', 'b', 'c'], 2, (id) => id)).toEqual({
      data: ['a', 'b'],
      pagination: { nextCursor: 'b' },
    });
    for (const rows of [[], ['a'], ['a', 'b']])
      expect(cursorPage(rows, 2, (id) => id)).toEqual({
        data: rows,
        pagination: { nextCursor: null },
      });
  });
});
