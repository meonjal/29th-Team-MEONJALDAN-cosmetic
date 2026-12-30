import assert from 'node:assert/strict';
import { FEED } from '../data/reviews';
import { clock, guideOf, stepsToReview } from './follow';

test('기다린 시간은 타이머가 되고, 나머지 말은 따라 할 말로 바뀐다', () => {
  assert.equal(guideOf({ productId: 'pad', note: '10분 올렸어요' }).wait, 600);
  assert.equal(
    guideOf({ productId: 'pad', note: '1분 기다렸어요' }).how,
    '바르고 1분 기다려요',
  );
  assert.equal(guideOf({ productId: 'pad' }).wait, 0);
  for (const step of FEED.flatMap((r) => r.steps))
    assert.doesNotMatch(guideOf(step).how, /[했랐렸았]어요$/);
  assert.equal(clock(90), '1:30');
});

test('기다리지 않고 넘긴 단계는 내 리뷰에 기다렸다고 적지 않는다', () => {
  const steps = [
    { productId: 'pad', note: '5분 올렸어요' },
    { productId: 'cushion', color: '21', note: '1분 기다렸어요' },
  ];
  assert.deepEqual(stepsToReview(steps, [0]), [{ productId: 'pad' }, steps[1]]);
});
