import { randomUUID } from 'node:crypto';

export const IMAGE_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const;
export type ImageType = keyof typeof IMAGE_EXTENSIONS;
export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export class InvalidUpload extends Error {}
export class InvalidPhotoKey extends Error {}
export class ProfilePhotoUpload {
  static requireOwned(userId: string, key: string) {
    if (
      typeof key !== 'string' ||
      !key.startsWith('users/' + userId + '/profile/') ||
      !/^users\/[a-f0-9-]{36}\/profile\/[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}\.(jpg|png|webp)$/.test(
        key,
      ) ||
      key.trim() !== key
    )
      throw new InvalidPhotoKey();
  }

  private constructor(
    readonly key: string,
    readonly contentType: ImageType,
    readonly contentLength: number,
  ) {}
  static create(userId: string, contentType: string, contentLength: number) {
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(
        userId,
      ) ||
      !Object.prototype.hasOwnProperty.call(IMAGE_EXTENSIONS, contentType) ||
      !Number.isSafeInteger(contentLength) ||
      contentLength < 1 ||
      contentLength > MAX_UPLOAD_BYTES
    )
      throw new InvalidUpload(
        '프로필 이미지 형식 또는 크기가 올바르지 않습니다.',
      );
    const type = contentType as ImageType;
    return new ProfilePhotoUpload(
      `users/${userId}/profile/${randomUUID()}.${IMAGE_EXTENSIONS[type]}`,
      type,
      contentLength,
    );
  }
}
