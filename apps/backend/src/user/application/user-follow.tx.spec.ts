import { randomUUID } from 'node:crypto';
import { SelfFollowNotAllowed } from '../domain/follow-pair';
import { FollowUserCommand } from './inbound/follow-user.usecase';
import { UserFollowTx } from './user-follow.tx';

jest.mock('@nestjs-cls/transactional', () => ({
  Transactional: () => () => undefined,
}));

it.each(['follow', 'unfollow'] as const)(
  '%s는 자기 관계를 저장소에 전달하지 않는다',
  async (action) => {
    const port = { add: jest.fn(), remove: jest.fn() };
    const id = randomUUID();
    await expect(
      new UserFollowTx({ record: jest.fn(), withdraw: jest.fn() }, port)[
        action
      ](new FollowUserCommand(id, id)),
    ).rejects.toThrow(SelfFollowNotAllowed);
    expect(port.add).not.toHaveBeenCalled();
    expect(port.remove).not.toHaveBeenCalled();
  },
);

it('등록과 해제는 같은 방향의 회원 쌍을 전달한다', async () => {
  const port = { add: jest.fn(), remove: jest.fn() };
  const tx = new UserFollowTx({ record: jest.fn(), withdraw: jest.fn() }, port);
  const command = new FollowUserCommand(randomUUID(), randomUUID());
  await tx.follow(command);
  await tx.unfollow(command);
  const pair = { followerId: command.userId, followeeId: command.targetUserId };
  expect(port.add).toHaveBeenCalledWith(pair);
  expect(port.remove).toHaveBeenCalledWith(pair);
});
