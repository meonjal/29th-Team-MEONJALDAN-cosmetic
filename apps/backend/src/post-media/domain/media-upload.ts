import { randomUUID } from 'node:crypto';
export const types = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
} as const;
export type Mime = keyof typeof types;
export type MediaType = 'IMAGE' | 'VIDEO';
export class InvalidMedia extends Error {}
export class UploadMissing extends Error {}
export class UploadConflict extends Error {}
export class MediaBusy extends Error {}
export class MediaUpload {
  private constructor(
    readonly id: string,
    readonly userId: string,
    readonly contentType: Mime,
    readonly mediaType: MediaType,
    readonly fileSize: number,
    readonly tempKey: string,
    readonly createdAt: Date,
    readonly expiresAt: Date,
  ) {}
  static issue(userId: string, contentType: string, fileSize: number) {
    if (!Object.hasOwn(types, contentType))
      throw new InvalidMedia('지원하지 않는 미디어 형식입니다.');
    const mime = contentType as Mime;
    const video = mime.startsWith('video/');
    const limit = video ? 50 : 10;
    if (
      !Number.isInteger(fileSize) ||
      fileSize < 1 ||
      fileSize > limit * 1024 * 1024
    )
      throw new InvalidMedia(
        '파일 크기는 1바이트 이상 ' + limit + 'MiB 이하여야 합니다.',
      );
    const id = randomUUID(),
      now = new Date();
    return new MediaUpload(
      id,
      userId,
      mime,
      video ? 'VIDEO' : 'IMAGE',
      fileSize,
      `post/temp/${userId}/${id}.${types[mime]}`,
      now,
      new Date(now.getTime() + 86400000),
    );
  }
}
export function checkMetadata(
  kind: MediaType,
  width: number,
  height: number,
  ms: number | null,
) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width * height > (kind === 'IMAGE' ? 50000000 : 10000000)
  )
    throw new InvalidMedia('지원하지 않는 미디어 해상도입니다.');
  if (
    kind === 'VIDEO' &&
    (ms === null || !Number.isSafeInteger(ms) || ms <= 0 || ms > 10000)
  )
    throw new InvalidMedia('영상은 10초 이하여야 합니다.');
}
