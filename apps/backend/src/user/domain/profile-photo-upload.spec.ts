import { randomUUID } from 'node:crypto';
import {
  InvalidUpload,
  MAX_UPLOAD_BYTES,
  ProfilePhotoUpload,
} from './profile-photo-upload';
it('인증된 사용자 아래에 매번 다른 객체 키를 생성한다', () => {
  const id = randomUUID();
  const create = () =>
    ProfilePhotoUpload.create(id, 'image/jpeg', MAX_UPLOAD_BYTES);
  expect(create().key).toMatch(
    new RegExp('^users/' + id + '/profile/[a-f0-9-]+\\.jpg$'),
  );
  expect(create().key).not.toBe(create().key);
});
it('허용한 이미지 형식과 크기만 발급한다', () => {
  for (const size of [0, -1, 1.2, MAX_UPLOAD_BYTES + 1])
    expect(() =>
      ProfilePhotoUpload.create(randomUUID(), 'image/png', size),
    ).toThrow(InvalidUpload);
  expect(() =>
    ProfilePhotoUpload.create(randomUUID(), 'image/svg+xml', 10),
  ).toThrow(InvalidUpload);
});
