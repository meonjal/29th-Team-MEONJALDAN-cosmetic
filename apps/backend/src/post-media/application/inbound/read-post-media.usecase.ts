import { InvalidMedia } from '../../domain/media-upload';
export type AttachedFile = {
  mediaType: 'IMAGE' | 'VIDEO';
  objectKey: string;
  thumbnailObjectKey: string | null;
};
export abstract class ReadPostMediaUseCase {
  abstract read(
    userId: string,
    files: readonly AttachedFile[],
  ): Promise<{ url: string; thumbnailUrl: string | null }[]>;
}

export function validateAttachedFiles(
  userId: string,
  files: readonly AttachedFile[],
) {
  // 한 건이라도 잘못 연결되면 서명 전 전체 요청을 중단한다.
  for (const file of files) {
    const video = file.mediaType === 'VIDEO';
    const prefix = 'post/' + userId + '/';
    const folder = prefix + (video ? 'videos/' : 'images/');
    const name = file.objectKey.slice(folder.length);
    const [token, ext] = name.split('.');
    const expectedThumbnail = video
      ? prefix + 'thumbnails/' + token + '.jpg'
      : null;
    if (
      !file.objectKey.startsWith(folder) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.[a-z0-9]+$/.test(
        name,
      ) ||
      !(video ? ['mp4', 'mov'] : ['jpg', 'webp', 'png']).includes(ext) ||
      file.thumbnailObjectKey !== expectedThumbnail
    )
      throw new InvalidMedia();
  }
}
