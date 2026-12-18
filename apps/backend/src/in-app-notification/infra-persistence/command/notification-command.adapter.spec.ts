import type { TransactionHost } from '@nestjs-cls/transactional';
import type { WriteAdapter } from '../../../app/persistence.module';
import { NotificationCommandAdapter } from './notification-command.adapter';

describe('게시글 알림 잠금', () => {
  const postId = '776b96bd-839c-4f0f-92d6-d8ea3b35aa32';

  function deletedPost() {
    const tx = {
      select: () => ({
        from: () => ({ where: async () => [{ postId }] }),
      }),
      execute: jest.fn().mockResolvedValue({ rowCount: 0 }),
      update: jest.fn(),
    };
    const commands = new NotificationCommandAdapter({
      tx,
    } as unknown as TransactionHost<WriteAdapter>);
    return { commands, tx };
  }

  it('조회 후 원글 잠금을 얻기 전에 삭제되면 읽음을 기록하지 않는다', async () => {
    const { commands, tx } = deletedPost();
    await expect(commands.read('recipient', 'notification')).resolves.toBe(
      false,
    );
    expect(tx.execute).toHaveBeenCalledTimes(1);
    expect(tx.update).not.toHaveBeenCalled();
  });

  it('삭제된 글에는 수신자를 조회하거나 알림을 추가하지 않는다', async () => {
    const { commands, tx } = deletedPost();
    await expect(
      commands.record({ type: 'POST_LIKED', actorUserId: 'actor', postId }),
    ).rejects.toThrow('알림 활동의 참조가 올바르지 않습니다.');
    expect(tx.execute).toHaveBeenCalledTimes(1);
  });
});
