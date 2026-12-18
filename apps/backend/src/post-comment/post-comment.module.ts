import { InAppNotificationModule } from '../in-app-notification/in-app-notification.module';
import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { UserModule } from '../user/user.module';
import { PostCommentService } from './application/post-comment.service';
import { PostCommentQueryPort } from './application/outbound/post-comment-query.port';
import { PostCommentQueryAdapter } from './infra-persistence/query/post-comment-query.adapter';
import {
  ListPostCommentsUseCase,
  UpdatePostCommentUseCase,
  DeletePostCommentUseCase,
  CreatePostCommentUseCase,
} from './application';
import { PostCommentCommandPort } from './application/outbound/post-comment-command.port';
import { PostCommentTx } from './application/post-comment.tx';
import { PostCommentCommandAdapter } from './infra-persistence/command/post-comment-command.adapter';
import { PostCommentController } from './presentation/post-comment.controller';

@Module({
  imports: [
    UserModule,
    InAppNotificationModule,
    PersistenceModule,
    SessionModule,
  ],
  controllers: [PostCommentController],
  providers: [
    PostCommentTx,
    { provide: CreatePostCommentUseCase, useExisting: PostCommentTx },
    { provide: UpdatePostCommentUseCase, useExisting: PostCommentTx },
    { provide: DeletePostCommentUseCase, useExisting: PostCommentTx },
    { provide: ListPostCommentsUseCase, useClass: PostCommentService },
    { provide: PostCommentQueryPort, useClass: PostCommentQueryAdapter },
    { provide: PostCommentCommandPort, useClass: PostCommentCommandAdapter },
  ],
})
export class PostCommentModule {}
