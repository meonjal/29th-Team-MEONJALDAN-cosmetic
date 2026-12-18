import { randomUUID } from 'node:crypto';
import { CreatePostCommand } from './inbound/create-post.usecase';
import { PostTx } from './post.tx';

jest.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

it('회원과 주제, 상품, 미디어 순으로 잠그고 누락된 주제가 있으면 발행하지 않는다', async () => {
  const command = new CreatePostCommand(randomUUID(), {
    topicIds: [randomUUID(), randomUUID()],
    mediaUploadIds: [randomUUID()],
  });
  const repo = {
    lockAuthorAndTopics: jest.fn().mockResolvedValue(false),
    snapshots: jest.fn().mockResolvedValue([]),
    lockMedia: jest
      .fn()
      .mockResolvedValue([
        { status: 'READY', expired: false, mediaType: 'IMAGE' },
      ]),
    lockPost: jest.fn(),
    attachedFiles: jest.fn(),
    markDeleted: jest.fn(),
    save: jest.fn(),
    attach: jest.fn(),
  };
  const notifications = { record: jest.fn(), withdraw: jest.fn() };
  await expect(
    new PostTx(notifications, repo).create(command),
  ).rejects.toMatchObject({
    code: 'POST_TOPIC_NOT_FOUND',
  });
  expect(repo.lockAuthorAndTopics).toHaveBeenCalledWith(
    command.userId,
    command.draft.topicIds,
  );
  expect(repo.lockAuthorAndTopics.mock.invocationCallOrder[0]).toBeLessThan(
    repo.snapshots.mock.invocationCallOrder[0],
  );
  expect(repo.snapshots.mock.invocationCallOrder[0]).toBeLessThan(
    repo.lockMedia.mock.invocationCallOrder[0],
  );
  expect(repo.save).not.toHaveBeenCalled();
  expect(repo.attach).not.toHaveBeenCalled();
  expect(notifications.record).not.toHaveBeenCalled();
});
