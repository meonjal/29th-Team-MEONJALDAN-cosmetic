import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import { InvalidMedia } from '../domain/media-upload';
import type {
  AttachedFile,
  ReadPostMediaUseCase,
} from './inbound/read-post-media.usecase';

@Injectable()
export class PostMediaReader implements ReadPostMediaUseCase {
  constructor(private readonly storage: ObjectStoragePort) {}
  async read(userId: string, files: readonly AttachedFile[]) {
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
    return Promise.all(
      files.map(async (file) => ({
        url: await this.storage.presignGet(file.objectKey, 300),
        thumbnailUrl: file.thumbnailObjectKey
          ? await this.storage.presignGet(file.thumbnailObjectKey, 300)
          : null,
      })),
    );
  }
}
