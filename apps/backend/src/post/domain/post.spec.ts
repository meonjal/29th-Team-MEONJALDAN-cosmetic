import { randomUUID } from 'node:crypto';
import { Post, PostDraft, PostError } from './post';
const id = randomUUID();
const topics = [randomUUID()];
const custom = { brandName: '브랜드', productName: '상품' };
it('본문과 직접 입력값을 정리하고 미디어 및 태그 순서를 보존한다', () => {
  const ids = [id, randomUUID()];
  const draft = new PostDraft('  ', ids, topics, [
    { ...custom, brandName: ' 브랜드 ' },
    { productVariantId: id },
  ]);
  const post = Post.publish(randomUUID(), draft, [
    { ...custom, productVariantId: id, variantName: null },
  ]);
  expect(post.topicIds).toEqual(topics);
  expect(post.content).toBeNull();
  expect(post.media.map((m) => [m.mediaUploadId, m.sortOrder])).toEqual([
    [id, 0],
    [ids[1], 1],
  ]);
  expect(post.productTags).toMatchObject([
    { ...custom, sortOrder: 0, productVariantId: null },
    { sortOrder: 1, productVariantId: id },
  ]);
});
it('길이와 개수 상한을 포함한다', () => {
  const draft = new PostDraft(
    '😀'.repeat(500),
    Array.from({ length: 5 }, () => randomUUID()),
    topics,
    Array.from({ length: 20 }, (_, i) => ({
      ...custom,
      variantName: String(i),
    })),
  );
  expect(draft.tags).toHaveLength(20);
});
it.each([
  () => new PostDraft('', [id], []),
  () => new PostDraft('', [id], ['립']),
  () => new PostDraft('', [id], [topics[0], topics[0].toUpperCase()]),
  () => new PostDraft('', [], topics),
  () =>
    new PostDraft(
      '',
      Array.from({ length: 6 }, () => randomUUID()),
      topics,
    ),
  () => new PostDraft('가'.repeat(501), [id], topics),
  () => new PostDraft('', [id, id.toUpperCase()], topics),
  () => new PostDraft('', [id], topics, Array(21).fill(custom)),
  () =>
    new PostDraft('', [id], topics, [
      custom,
      { ...custom, productName: ' 상품 ' },
    ]),
  () =>
    new PostDraft('', [id], topics, [
      { productVariantId: id },
      { productVariantId: id.toUpperCase() },
    ]),
  () => new PostDraft('', [id], topics, [{ ...custom, productVariantId: id }]),
  () => new PostDraft('', [id], topics, [{ ...custom, variantName: ' ' }]),
  () =>
    new PostDraft('', [id], topics, [{ ...custom, brandName: 'a'.repeat(41) }]),
  () =>
    new PostDraft('', [id], topics, [
      { ...custom, productName: 'a'.repeat(201) },
    ]),
  () =>
    new PostDraft('', [id], topics, [
      { ...custom, variantName: 'a'.repeat(101) },
    ]),
])('잘못된 입력 %#을 거절한다', (make) => expect(make).toThrow(PostError));

it.each([0, 0.000001, 0.000249, 0.999999, 1])(
  '태그 좌표 %s를 첨부 ID에 연결한다',
  (x) => {
    const ids = [randomUUID(), id];
    const placement = { mediaUploadId: id.toUpperCase(), x, y: 1 };
    const draft = new PostDraft('', ids, topics, [{ ...custom, placement }]);
    const post = Post.publish(randomUUID(), draft, []);
    expect(post.productTags[0].placement).toEqual({
      postMediaId: post.media[1].id,
      position: { x, y: 1 },
    });
    expect(
      () => new PostDraft('', ids, topics, [{ ...custom, placement }, custom]),
    ).toThrow(PostError);
  },
);
it.each([-0.000001, 1.000001, 0.1234567, NaN, Infinity])(
  '좌표 %s는 반올림 없이 거부한다',
  (x) => {
    for (const coords of [
      { x, y: 0 },
      { x: 0, y: x },
    ]) {
      expect(
        () =>
          new PostDraft('', [id], topics, [
            { ...custom, placement: { mediaUploadId: id, ...coords } },
          ]),
      ).toThrow(PostError);
    }
  },
);

it('작성자만 삭제하며 이미 삭제된 글은 다른 회원에게 노출하지 않는다', () => {
  const owned = { userId: id, deletedAt: null };
  const deleted = { ...owned, deletedAt: new Date() };
  expect(Post.delete(owned, id)).toBe(true);
  expect(Post.delete(deleted, id)).toBe(false);
  expect(() => Post.delete(owned, randomUUID())).toThrow(
    expect.objectContaining({ code: 'POST_FORBIDDEN' }),
  );
  for (const post of [deleted, undefined])
    expect(() => Post.delete(post, randomUUID())).toThrow(
      expect.objectContaining({ code: 'POST_NOT_FOUND' }),
    );
});
