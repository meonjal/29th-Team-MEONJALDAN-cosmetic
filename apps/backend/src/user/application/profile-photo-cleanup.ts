import {
  Injectable,
  Logger,
  type OnModuleInit,
  type OnModuleDestroy,
} from '@nestjs/common';
import { ProfilePhotosUseCase } from './inbound/profile-photos.usecase';
import { PhotoDeletionPort } from './outbound/photo-deletion.port';
@Injectable()
export class ProfilePhotoCleanup implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private active?: Promise<void>;
  constructor(
    private readonly queue: PhotoDeletionPort,
    private readonly photos: ProfilePhotosUseCase,
  ) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      if (!this.active)
        this.active = this.process().finally(() => {
          this.active = undefined;
        });
    }, 30000);
    this.timer.unref();
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.active;
  }
  async process(keys?: readonly string[]) {
    if (keys && !keys.length) return;
    try {
      const batch = await this.queue.claim(keys);
      await Promise.all(
        batch.map(async (job) => {
          try {
            await this.photos.deletePhoto(job.userId, job.key);
            await this.queue.complete(job.key, job.final);
          } catch {
            Logger.warn('프로필 사진 삭제를 재시도합니다.', '프로필 사진 정리');
          }
        }),
      );
    } catch {
      Logger.warn(
        '프로필 사진 삭제 대기열을 다시 확인합니다.',
        '프로필 사진 정리',
      );
    }
  }
}
