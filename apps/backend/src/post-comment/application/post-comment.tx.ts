import { ActivityNotificationUseCase } from '../../in-app-notification/application';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import type {
  EditComment,
  TargetComment,
  UpdatePostCommentUseCase,
  DeletePostCommentUseCase,
} from './inbound/manage-post-comments.usecase';
import { authorize, editContent, PostComment } from '../domain/post-comment';
import type {
  CreatePostCommentCommand,
  CreatePostCommentUseCase,
} from './inbound/create-post-comment.usecase';
import { PostCommentCommandPort } from './outbound/post-comment-command.port';

@Injectable()
export class PostCommentTx
  implements
    CreatePostCommentUseCase,
    UpdatePostCommentUseCase,
    DeletePostCommentUseCase
{
  constructor(
    private readonly notifications: ActivityNotificationUseCase,
    private readonly comments: PostCommentCommandPort,
  ) {}

  @Transactional()
  async create({ postId, userId, content }: CreatePostCommentCommand) {
    const saved = await this.comments.save(
      PostComment.create(postId, userId, content),
    );
    await this.notifications.record({
      type: 'POST_COMMENTED',
      actorUserId: userId,
      postId,
      commentId: saved.id,
    });
    return saved;
  }

  @Transactional()
  async update({
    postId,
    commentId: id,
    userId,
    content,
    expectedVersion,
  }: EditComment) {
    const current = authorize(
      await this.comments.lock(postId, id, userId),
      userId,
      'edit',
    );
    const text = editContent(current, expectedVersion, content);
    if (text === current.content)
      return {
        id,
        content: text,
        version: current.version,
        editedAt: current.version === 1 ? null : current.updatedAt,
      };
    return { id, content: text, ...(await this.comments.edit(id, text)) };
  }
  @Transactional()
  async delete({ postId, commentId, userId }: TargetComment) {
    const current = authorize(
      await this.comments.lock(postId, commentId, userId),
      userId,
      'delete',
    );
    if (current.content === null) return;
    await this.comments.erase(commentId);
    await this.notifications.withdraw({
      type: 'POST_COMMENTED',
      actorUserId: userId,
      recipientUserId: current.postAuthorId,
      postId,
      commentId,
    });
  }
}
