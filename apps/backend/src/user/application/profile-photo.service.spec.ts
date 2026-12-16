import { randomUUID } from 'node:crypto';
import type { ObjectStoragePort } from '../../storage/application';
import {
  InvalidPhotoKey,
  ProfilePhotoUpload,
} from '../domain/profile-photo-upload';
import { ProfilePhotoService } from './profile-photo.service';

it('다른 사용자의 키로는 조회·확인·삭제를 저장소에 요청하지 않는다', async () => {
  const storage = {
    readUpload: jest.fn(),
    writeObject: jest.fn(),
    exists: jest.fn(),
    presignGet: jest.fn(),
    deleteObject: jest.fn(),
    presignPut: jest.fn(),
  } satisfies ObjectStoragePort;
  const photos = new ProfilePhotoService(storage),
    owner = randomUUID();
  const own = ProfilePhotoUpload.create(owner, 'image/png', 10).key,
    foreign = ProfilePhotoUpload.create(randomUUID(), 'image/png', 10).key;
  await expect(photos.verifyUploaded(owner, [own, foreign])).rejects.toThrow(
    InvalidPhotoKey,
  );
  await expect(photos.readUrls(owner, [own, foreign])).rejects.toThrow(
    InvalidPhotoKey,
  );
  await expect(photos.deletePhoto(owner, foreign)).rejects.toThrow(
    InvalidPhotoKey,
  );
  for (const operation of Object.values(storage))
    expect(operation).not.toHaveBeenCalled();
});
