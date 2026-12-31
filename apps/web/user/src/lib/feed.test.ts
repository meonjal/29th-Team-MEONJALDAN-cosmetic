import assert from 'node:assert/strict';
import { PRODUCTS, productOf } from '../data/products';
import { FEED, reviewOf, REVIEWS } from '../data/reviews';
import { personOf } from '../data/people';
import {
  feedOf,
  findProducts,
  findReviews,
  followingFeed,
  headlineOf,
  inTone,
  josa,
} from './feed';

const me = { skinType: '수부지' as const, concerns: ['트러블' as const] };

test('나와 닮은 피드는 피부타입과 고민이 모두 같은 사람이 맨 앞이고, 아무도 빠지지 않는다', () => {
  const feed = feedOf(FEED, 'similar', me);
  assert.equal(feed[0].id, 'pad-cushion');
  assert.equal(feed.length, FEED.length);
});

test('랭킹은 많이 저장한 순서다', () => {
  const saves = feedOf(FEED, 'ranking', me).map((r) => r.saves);
  assert.deepEqual(
    saves,
    [...saves].sort((a, b) => b - a),
  );
});

test('퍼스널컬러로 고르면 그 톤을 적은 사람만 남고, 고르지 않으면 그대로다', () => {
  const warm = inTone(FEED, '봄 웜');
  assert.ok(warm.length && warm.every((r) => r.personalColor === '봄 웜'));
  assert.equal(inTone(FEED).length, FEED.length);
});

test('팔로잉은 팔로우한 사람의 리뷰만 최신순으로 모은다', () => {
  assert.deepEqual(followingFeed(REVIEWS, []), []);
  const mine = followingFeed(REVIEWS, ['볼터치장인', '속건조탈출']);
  assert.deepEqual(
    mine.map((r) => r.id),
    [
      'pad-ten-minutes',
      'raspberry-cheek',
      'pad-barrier-cream',
      'crayon-1',
      'pad-3',
    ],
  );
});

test('화면에서 이어지는 리뷰와 제품이 모두 있다', () => {
  const rows = PRODUCTS.flatMap((p) => [
    ...(p.combos ?? []),
    ...(p.colors ?? []).flatMap((c) => c.combos ?? []),
  ]);
  const swaps = FEED.flatMap((r) => r.swaps ?? []);
  assert.ok(rows.length && swaps.length);
  for (const { reviewId } of [...rows, ...swaps]) {
    const review = reviewOf(reviewId);
    assert.ok(review, reviewId);
    review.steps.forEach(productOf);
  }
  for (const p of PRODUCTS) p.together?.forEach(productOf);
});

test('제품 화면의 조합에는 그 제품이 들어 있다', () => {
  for (const p of PRODUCTS) {
    for (const { reviewId } of p.combos ?? []) {
      assert.ok(
        reviewOf(reviewId)?.steps.some((s) => s.productId === p.slug),
        `${p.slug}: ${reviewId}`,
      );
    }
  }
});

test('제품, 고민, 바른 때로 찾는다', () => {
  assert.equal(findProducts(PRODUCTS, '선크림').length, 3);
  const sun = findReviews(FEED, '선크림');
  assert.ok(
    sun.length >= 2 &&
      sun.every((r) => r.steps.some((s) => productOf(s).category === '선크림')),
  );
  assert.ok(
    findReviews(FEED, '트러블').every((r) => r.concerns?.includes('트러블')),
  );
  assert.ok(findReviews(FEED, '자기 전').length > 0);
  assert.deepEqual(findReviews(FEED, ' '), []);
});

test('받침에 맞는 조사를 붙인다', () => {
  assert.equal(josa('딸기우유', '이', '가'), '딸기우유가');
  assert.equal(josa('선크림', '이', '가'), '선크림이');
  assert.equal(josa('수부지', '으로', '로'), '수부지로');
  assert.equal(josa('건성', '으로', '로'), '건성으로');
});

test('내 리뷰 제목은 바른 순서와 결과로 만든다', () => {
  assert.equal(
    headlineOf([productOf('crayon'), productOf('tint')], '안 번져요'),
    '크레용 다음에 틴트,\n안 번져요',
  );
  assert.equal(
    headlineOf([productOf('tint')], '안 번져요'),
    '틴트,\n안 번져요',
  );
});

test('글쓴이 화면에는 그 사람의 리뷰만 최신순으로 나오고, 어느 리뷰에서나 피부타입이 같다', () => {
  assert.deepEqual(
    personOf('볼터치장인')?.reviews.map((r) => r.id),
    ['raspberry-cheek', 'crayon-1', 'pad-3'],
  );
  assert.equal(personOf('없는사람'), undefined);
  for (const r of REVIEWS)
    assert.equal(personOf(r.nickname)!.reviews[0].skinType, r.skinType, r.id);
});
