import { randomUUID } from 'node:crypto';
import { MediaUpload, InvalidMedia, checkMetadata } from './media-upload';
const owner = randomUUID();
it.each([
  ['image/png', 10],
  ['image/webp', 10],
  ['image/jpeg', 10],
  ['video/mp4', 50],
  ['video/quicktime', 50],
] as const)('%s 크기와 만료 경계를 적용한다', (mime, mb) => {
  const max = mb * 1024 * 1024;
  const upload = MediaUpload.issue(owner, mime, max);
  expect(upload.expiresAt.getTime() - upload.createdAt.getTime()).toBe(
    86400000,
  );
  expect(upload.tempKey).toMatch('post/temp/' + owner + '/');
  for (const n of [0, -1, 1.5, max + 1])
    expect(() => MediaUpload.issue(owner, mime, n)).toThrow(InvalidMedia);
});
it('허용되지 않은 형식과 10초 초과, 잘못된 해상도를 거부한다', () => {
  expect(() => MediaUpload.issue(owner, 'image/svg+xml', 50)).toThrow(
    InvalidMedia,
  );
  expect(() => checkMetadata('VIDEO', 10, 10, 10000)).not.toThrow();
  for (const d of [null, 0, NaN, 10001])
    expect(() => checkMetadata('VIDEO', 10, 10, d)).toThrow(InvalidMedia);
  expect(() => checkMetadata('IMAGE', 0, 1, null)).toThrow(InvalidMedia);
});
