import { randomUUID } from 'node:crypto';
import { MediaCleanup } from './media-cleanup';
import type { MediaPort } from './outbound/media.port';
import type { ObjectStoragePort } from '../../storage/application';

it('타인 파일은 건드리지 않고 삭제 성공한 키만 완료한다', async () => {
  const userId = randomUUID();
  const keys = [userId, userId, randomUUID()].map(
    (id) => 'post/' + id + '/images/' + randomUUID() + '.jpg',
  );
  const finishRetired = jest.fn();
  const repo = {
    claimRetired: async () => keys.map((key) => ({ key, userId })),
    finishRetired,
    due: async () => [],
  } as unknown as MediaPort;
  const deleteObject = jest.fn().mockRejectedValueOnce(new Error());
  await new MediaCleanup(repo, {
    deleteObject,
  } as unknown as ObjectStoragePort).process();
  expect(deleteObject.mock.calls).toEqual([[keys[0]], [keys[1]]]);
  expect(finishRetired.mock.calls).toEqual([[keys[1]]]);
});
