import { validateAttachedFiles } from './inbound/read-post-media.usecase';
import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import type {
  AttachedFile,
  ReadPostMediaUseCase,
} from './inbound/read-post-media.usecase';

@Injectable()
export class PostMediaReader implements ReadPostMediaUseCase {
  constructor(private readonly storage: ObjectStoragePort) {}
  async read(userId: string, files: readonly AttachedFile[]) {
    validateAttachedFiles(userId, files);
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
