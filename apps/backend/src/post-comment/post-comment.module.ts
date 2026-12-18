import { InAppNotificationModule } from '../in-app-notification/in-app-notification.module';
import { Module } from '@nestjs/common';
import { PersistenceModule } from '../app/persistence.module';
import { SessionModule } from '../auth/session.module';
import { CreatePostCommentUseCase } from './application';
import { PostCommentCommandPort } from './application/outbound/post-comment-command.port';
import { PostCommentTx } from './application/post-comment.tx';
import { PostCommentCommandAdapter } from './infra-persistence/command/post-comment-command.adapter';
import { PostCommentController } from './presentation/post-comment.controller';

@Module({
  imports: [InAppNotificationModule, PersistenceModule, SessionModule],
  controllers: [PostCommentController],
  providers: [
    { provide: CreatePostCommentUseCase, useClass: PostCommentTx },
    { provide: PostCommentCommandPort, useClass: PostCommentCommandAdapter },
  ],
})
export class PostCommentModule {}
