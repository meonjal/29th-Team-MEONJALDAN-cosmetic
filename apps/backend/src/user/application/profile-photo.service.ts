import { ProfilePhotosUseCase } from './inbound/profile-photos.usecase';
import {
  ProfilePhotoUpload,
  InvalidPhotoKey,
} from '../domain/profile-photo-upload';
import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import type {
  IssueProfilePhotoUploadCommand,
  IssueProfilePhotoUploadUrlUseCase,
} from './inbound/issue-profile-photo-upload-url.usecase';
@Injectable()
export class ProfilePhotoService
  implements IssueProfilePhotoUploadUrlUseCase, ProfilePhotosUseCase
{
  constructor(private readonly storage: ObjectStoragePort) {}
  async deletePhoto(userId: string, key: string) {
    ProfilePhotoUpload.requireOwned(userId, key);
    await this.storage.deleteObject(key);
  }
  async verifyUploaded(userId: string, keys: readonly string[]) {
    keys.forEach((key) => ProfilePhotoUpload.requireOwned(userId, key));
    const found = await Promise.all(
      keys.map((key) => this.storage.exists(key)),
    );
    if (found.includes(false)) throw new InvalidPhotoKey();
  }
  async readUrls(userId: string, keys: readonly string[]) {
    keys.forEach((key) => ProfilePhotoUpload.requireOwned(userId, key));
    return Promise.all(keys.map((key) => this.storage.presignGet(key, 300)));
  }
  async execute({ object }: IssueProfilePhotoUploadCommand) {
    const expiresInSeconds = 300;
    const uploadUrl = await this.storage.presignPut(object, expiresInSeconds);
    return { objectKey: object.key, uploadUrl, expiresInSeconds };
  }
}
