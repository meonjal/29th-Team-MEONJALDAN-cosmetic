import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { CreatePostUseCase } from './application';
import { PostCommandPort } from './application/outbound/post-command.port';
import { PostTx } from './application/post.tx';
import { PostCommandAdapter } from './infra-persistence/command/post-command.adapter';
import { PostController } from './presentation/post.controller';
@Module({
  imports: [PersistenceModule, SessionModule],
  controllers: [PostController],
  providers: [
    { provide: CreatePostUseCase, useClass: PostTx },
    { provide: PostCommandPort, useClass: PostCommandAdapter },
  ],
})
export class PostModule {}
