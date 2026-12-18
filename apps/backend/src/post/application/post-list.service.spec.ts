import { PostListService } from './post-list.service';

it('삭제된 저장 글도 커서에 포함하고 사진과 첨부를 서명하지 않는다', async () => {
  const first = { id: 'a', at: '2026-01-01T00:00:00.000001Z', post: null };
  const query = {
    find: jest.fn().mockResolvedValue([first, { ...first, id: '0' }]),
  };
  const media = { read: jest.fn() };
  const photos = { readUrls: jest.fn() };
  const service = new PostListService(query, media, photos);
  await expect(
    service.bookmarks({ viewerId: 'reader', limit: 1 }),
  ).resolves.toEqual({
    items: [
      {
        postId: first.id,
        bookmarkedAt: first.at,
        status: 'DELETED',
        post: null,
      },
    ],
    next: { postId: first.id, at: first.at },
  });
  expect(media.read).not.toHaveBeenCalled();
  expect(photos.readUrls).not.toHaveBeenCalled();
});
