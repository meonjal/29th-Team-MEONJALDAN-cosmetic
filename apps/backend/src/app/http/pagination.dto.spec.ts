import { ValidationPipe } from '@nestjs/common';
import { OffsetPageQuery, CursorPageQuery } from './pagination.dto';

describe('페이지 요청', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });
  function parse(
    query: object,
    metatype: typeof OffsetPageQuery | typeof CursorPageQuery,
  ) {
    return pipe.transform(query, { type: 'query', metatype });
  }
  it('기본값과 10진수 쿼리를 변환한다', async () => {
    await expect(parse({}, OffsetPageQuery)).resolves.toEqual({
      offset: 0,
      limit: 20,
    });
    await expect(
      parse({ offset: '20', limit: '100' }, OffsetPageQuery),
    ).resolves.toEqual({ offset: 20, limit: 100 });
    await expect(parse({ cursor: 'opaque' }, CursorPageQuery)).resolves.toEqual(
      { cursor: 'opaque', limit: 20 },
    );
  });
  it('범위를 벗어난 수, 중복 파라미터와 잘못된 커서를 거절한다', async () => {
    for (const query of [
      { limit: '0' },
      { limit: '101' },
      { offset: '-1' },
      { offset: '1.5' },
      { offset: '' },
      { limit: ['1', '2'] },
      { offset: '9007199254740992' },
    ]) {
      await expect(parse(query, OffsetPageQuery)).rejects.toThrow();
    }
    for (const query of [
      { cursor: '' },
      { offset: '10' },
      { cursor: 'a'.repeat(2049) },
    ])
      await expect(parse(query, CursorPageQuery)).rejects.toThrow();
  });
});
