import { InAppNotificationModule } from '../in-app-notification/in-app-notification.module';
import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { PostBookmarkController } from './presentation/post-bookmark.controller';
import { PostLikeController } from './presentation/post-like.controller';
import { PostBookmarkTx } from './application/post-bookmark.tx';
import { PostLikeTx } from './application/post-like.tx';
import { PostBookmarkCommandPort } from './application/outbound/post-bookmark-command.port';
import { PostLikeCommandPort } from './application/outbound/post-like-command.port';
import { PostBookmarkCommandAdapter } from './infra-persistence/command/post-bookmark-command.adapter';
import { PostLikeCommandAdapter } from './infra-persistence/command/post-like-command.adapter';
import {
  CreatePostUseCase,
  LikePostUseCase,
  BookmarkPostUseCase,
} from './application';
import { PostCommandPort } from './application/outbound/post-command.port';
import { PostTx } from './application/post.tx';
import { PostCommandAdapter } from './infra-persistence/command/post-command.adapter';
import { PostController } from './presentation/post.controller';
@Module({
  imports: [InAppNotificationModule, PersistenceModule, SessionModule],
  controllers: [PostController, PostLikeController, PostBookmarkController],
  providers: [
    { provide: BookmarkPostUseCase, useClass: PostBookmarkTx },
    { provide: LikePostUseCase, useClass: PostLikeTx },
    { provide: PostBookmarkCommandPort, useClass: PostBookmarkCommandAdapter },
    { provide: PostLikeCommandPort, useClass: PostLikeCommandAdapter },
    { provide: CreatePostUseCase, useClass: PostTx },
    { provide: PostCommandPort, useClass: PostCommandAdapter },
  ],
})
export class PostModule {}
