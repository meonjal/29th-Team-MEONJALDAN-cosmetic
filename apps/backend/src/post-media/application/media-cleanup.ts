import {
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import { MediaPort } from './outbound/media.port';
@Injectable()
export class MediaCleanup implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  constructor(
    private readonly repo: MediaPort,
    private readonly storage: ObjectStoragePort,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      if (!this.active)
        this.active = this.process()
          .catch(() => {
            Logger.warn('미디어 만료 처리를 재시도합니다.');
          })
          .finally(() => {
            this.active = undefined;
          });
    }, 60000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }
  async process() {
    for (const { key, userId } of await this.repo.claimRetired()) {
      try {
        const prefix = 'post/' + userId + '/';
        if (
          !key.startsWith(prefix) ||
          !/^(images|videos|thumbnails)\/[a-f0-9-]{36}\.(jpg|png|webp|mp4|mov)$/.test(
            key.slice(prefix.length),
          )
        ) {
          Logger.warn('게시글 미디어 삭제 경로를 확인하세요.');
          continue;
        }
        await this.storage.deleteObject(key);
        await this.repo.finishRetired(key);
      } catch {
        Logger.warn('게시글 미디어 삭제를 재시도합니다.');
      }
    }
    for (const row of await this.repo.due()) {
      try {
        await this.storage.deleteObject(row.tempKey);
        for (const key of row.stagedKeys) await this.storage.deleteObject(key);
        if (row.status === 'EXPIRED') {
          if (row.thumbnailObjectKey)
            await this.storage.deleteObject(row.thumbnailObjectKey);
          if (row.objectKey) await this.storage.deleteObject(row.objectKey);
        }
        await this.repo.cleaned(row.id);
      } catch {
        Logger.warn('미디어 파일 삭제를 재시도합니다.');
      }
    }
  }
}
