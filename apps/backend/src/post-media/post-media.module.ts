import { MediaTx } from './application/media.tx';
import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { StorageModule } from '../storage/storage.module';
import { MediaUseCase } from './application';
import { MediaPort, MediaInspector } from './application/outbound/media.port';
import { MediaService } from './application/media.service';
import { MediaCleanup } from './application/media-cleanup';
import { MediaController } from './presentation/media.controller';
import { MediaAdapter } from './infra-persistence/command/media.adapter';
import { FfmpegAdapter } from './infra-external/ffmpeg.adapter';

@Module({
  imports: [PersistenceModule, SessionModule, StorageModule],
  controllers: [MediaController],
  providers: [
    MediaCleanup,
    MediaTx,
    { provide: MediaUseCase, useClass: MediaService },
    { provide: MediaPort, useClass: MediaAdapter },
    { provide: MediaInspector, useClass: FfmpegAdapter },
  ],
})
export class PostMediaModule {}
