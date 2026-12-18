import { randomUUID } from 'node:crypto';
import { PostCommentService } from './post-comment.service';

it('표시할 댓글에서만 작성자 사진을 한 번씩 서명하고 다른 회원의 키를 노출하지 않는다', async () => {
  const viewerId = randomUUID(),
    postId = randomUUID();
  const profileKey = 'users/' + viewerId + '/profile/' + randomUUID() + '.png';
  const row = {
    id: randomUUID(),
    createdAt: new Date(),
    at: '2026-12-18T03:00:00.000001Z',
    version: 1,
    content: '댓글',
    editedAt: null,
    profileKey,
    author: {
      id: viewerId,
      profileImageUrl: null,
      nickname: null,
      isPostAuthor: false,
    },
    viewer: { isAuthor: true },
  };
  const readUrls = jest
    .fn()
    .mockResolvedValue(['https://example.org/photo.png']);
  const service = new PostCommentService(
    {
      find: async () => [
        row,
        { ...row, id: randomUUID() },
        {
          ...row,
          id: randomUUID(),
          author: { ...row.author, id: randomUUID() },
        },
        {
          ...row,
          id: randomUUID(),
          profileKey: 'users/' + viewerId + '/profile/' + randomUUID() + '.png',
        },
      ],
    },
    { readUrls },
  );
  const result = await service.list({ postId, viewerId, limit: 3 });
  expect(readUrls).toHaveBeenCalledTimes(1);
  expect(result.items.map((i) => i.author.profileImageUrl)).toEqual([
    'https://example.org/photo.png',
    'https://example.org/photo.png',
    null,
  ]);
  expect(result.items[0]).not.toHaveProperty('profileKey');
  expect(result.next?.at).toBe(row.at);
});
