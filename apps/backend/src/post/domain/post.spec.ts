import { randomUUID } from 'node:crypto';
import { Post, PostDraft, PostError } from './post';
const id = randomUUID();
const custom = { brandName: '브랜드', productName: '상품' };
it('본문과 직접 입력값을 정리하고 미디어 및 태그 순서를 보존한다', () => {
  const ids = [id, randomUUID()];
  const draft = new PostDraft('  ', ids, [
    { ...custom, brandName: ' 브랜드 ' },
    { productVariantId: id },
  ]);
  const post = Post.publish(randomUUID(), draft, [
    { ...custom, productVariantId: id, variantName: null },
  ]);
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
    '😀'.repeat(2000),
    Array.from({ length: 10 }, () => randomUUID()),
    Array.from({ length: 20 }, (_, i) => ({
      ...custom,
      variantName: String(i),
    })),
  );
  expect(draft.tags).toHaveLength(20);
});
it.each([
  () => new PostDraft('', []),
  () => new PostDraft('', Array(11).fill(id)),
  () => new PostDraft('가'.repeat(2001), [id]),
  () => new PostDraft('', [id, id.toUpperCase()]),
  () => new PostDraft('', [id], Array(21).fill(custom)),
  () => new PostDraft('', [id], [custom, { ...custom, productName: ' 상품 ' }]),
  () =>
    new PostDraft(
      '',
      [id],
      [{ productVariantId: id }, { productVariantId: id.toUpperCase() }],
    ),
  () => new PostDraft('', [id], [{ ...custom, productVariantId: id }]),
  () => new PostDraft('', [id], [{ ...custom, variantName: ' ' }]),
  () => new PostDraft('', [id], [{ ...custom, brandName: 'a'.repeat(41) }]),
  () => new PostDraft('', [id], [{ ...custom, productName: 'a'.repeat(201) }]),
  () => new PostDraft('', [id], [{ ...custom, variantName: 'a'.repeat(101) }]),
])('잘못된 입력 %#을 거절한다', (make) => expect(make).toThrow(PostError));
