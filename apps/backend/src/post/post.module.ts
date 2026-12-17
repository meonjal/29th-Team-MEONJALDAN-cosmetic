import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { PostLikeController } from './presentation/post-like.controller';
import { PostLikeTx } from './application/post-like.tx';
import { PostLikeCommandPort } from './application/outbound/post-like-command.port';
import { PostLikeCommandAdapter } from './infra-persistence/command/post-like-command.adapter';
import { CreatePostUseCase, LikePostUseCase } from './application';
import { PostCommandPort } from './application/outbound/post-command.port';
import { PostTx } from './application/post.tx';
import { PostCommandAdapter } from './infra-persistence/command/post-command.adapter';
import { PostController } from './presentation/post.controller';
@Module({
  imports: [PersistenceModule, SessionModule],
  controllers: [PostController, PostLikeController],
  providers: [
    { provide: LikePostUseCase, useClass: PostLikeTx },
    { provide: PostLikeCommandPort, useClass: PostLikeCommandAdapter },
    { provide: CreatePostUseCase, useClass: PostTx },
    { provide: PostCommandPort, useClass: PostCommandAdapter },
  ],
})
export class PostModule {}
