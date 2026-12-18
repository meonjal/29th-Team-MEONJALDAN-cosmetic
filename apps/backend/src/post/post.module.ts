import { InAppNotificationModule } from '../in-app-notification/in-app-notification.module';
import { PostListController } from './presentation/post-list.controller';
import { ListPostsUseCase } from './application';
import { PostListService } from './application/post-list.service';
import { PostListQueryPort } from './application/outbound/post-list-query.port';
import { PostListQueryAdapter } from './infra-persistence/query/post-list-query.adapter';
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
  GetPostDetailUseCase,
  CreatePostUseCase,
  DeletePostUseCase,
  LikePostUseCase,
  BookmarkPostUseCase,
} from './application';
import { PostCommandPort } from './application/outbound/post-command.port';
import { PostTx } from './application/post.tx';
import { PostCommandAdapter } from './infra-persistence/command/post-command.adapter';
import { UserModule } from '../user/user.module';
import { PostMediaModule } from '../post-media/post-media.module';
import { PostDetailService } from './application/post-detail.service';
import { PostDetailQueryPort } from './application/outbound/post-detail-query.port';
import { PostDetailQueryAdapter } from './infra-persistence/query/post-detail-query.adapter';
import { PostController } from './presentation/post.controller';
@Module({
  imports: [
    UserModule,
    PostMediaModule,
    InAppNotificationModule,
    PersistenceModule,
    SessionModule,
  ],
  controllers: [
    PostListController,
    PostController,
    PostLikeController,
    PostBookmarkController,
  ],
  providers: [
    { provide: ListPostsUseCase, useClass: PostListService },
    { provide: PostListQueryPort, useClass: PostListQueryAdapter },
    { provide: GetPostDetailUseCase, useClass: PostDetailService },
    { provide: PostDetailQueryPort, useClass: PostDetailQueryAdapter },
    { provide: BookmarkPostUseCase, useClass: PostBookmarkTx },
    { provide: LikePostUseCase, useClass: PostLikeTx },
    { provide: PostBookmarkCommandPort, useClass: PostBookmarkCommandAdapter },
    { provide: PostLikeCommandPort, useClass: PostLikeCommandAdapter },
    PostTx,
    { provide: CreatePostUseCase, useExisting: PostTx },
    { provide: DeletePostUseCase, useExisting: PostTx },
    { provide: PostCommandPort, useClass: PostCommandAdapter },
  ],
})
export class PostModule {}
