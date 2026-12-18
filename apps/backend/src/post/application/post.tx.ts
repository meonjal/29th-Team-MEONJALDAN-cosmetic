import { validateAttachedFiles } from '../../post-media/application';
import type { DeletePostUseCase } from './inbound/delete-post.usecase';
import { ActivityNotificationUseCase } from '../../in-app-notification/application';
import { Injectable } from '@nestjs/common';
import { Transactional } from '@nestjs-cls/transactional';
import { Post, PostError } from '../domain/post';
import { PostCommandPort } from './outbound/post-command.port';
import type { CreatePostCommand, CreatePostUseCase } from './index';
const expired = () =>
  new PostError('POST_MEDIA_EXPIRED', '미디어가 만료됐습니다.');
@Injectable()
export class PostTx implements CreatePostUseCase, DeletePostUseCase {
  constructor(
    private readonly notifications: ActivityNotificationUseCase,
    private readonly repo: PostCommandPort,
  ) {}
  @Transactional()
  async delete(postId: string, userId: string) {
    const post = await this.repo.lockPost(postId, userId);
    if (!Post.delete(post, userId)) return;
    const files = await this.repo.attachedFiles(postId, userId);
    if (!files.length || files.length > 5)
      throw new Error('게시글 첨부 개수가 올바르지 않습니다.');
    validateAttachedFiles(userId, files);
    const keys = files.flatMap((file) =>
      file.thumbnailObjectKey
        ? [file.objectKey, file.thumbnailObjectKey]
        : [file.objectKey],
    );
    await this.repo.markDeleted(postId, userId, [...new Set(keys)]);
  }

  @Transactional()
  async create({ userId, draft }: CreatePostCommand) {
    const ids = draft.mediaUploadIds;
    // 잠금은 회원부터 획득하되 기존 오류 우선순위(미디어 → 옵션 → 주제)를 유지한다.
    const topicsExist = await this.repo.lockAuthorAndTopics(
      userId,
      draft.topicIds,
    );
    const snapshots = await this.repo.snapshots(draft.variantIds);
    const rows = await this.repo.lockMedia(userId, ids);
    if (rows.length !== ids.length)
      throw new PostError('POST_MEDIA_NOT_FOUND', '미디어를 찾을 수 없습니다.');
    for (const row of rows) {
      if (row.status === 'ATTACHED')
        throw new PostError(
          'POST_MEDIA_ALREADY_ATTACHED',
          '이미 첨부한 미디어입니다.',
        );
      if (row.expired || row.status === 'EXPIRED') throw expired();
      if (row.status !== 'READY')
        throw new PostError(
          'POST_MEDIA_NOT_READY',
          '첨부할 수 없는 미디어입니다.',
        );
    }
    draft.validateMediaTypes(rows);
    const post = Post.publish(userId, draft, snapshots);
    if (!topicsExist)
      throw new PostError(
        'POST_TOPIC_NOT_FOUND',
        '선택한 주제를 찾을 수 없습니다.',
      );
    const result = await this.repo.save(post);
    if ((await this.repo.attach(userId, ids)) !== ids.length) throw expired();
    await this.notifications.record({
      type: 'FOLLOWED_USER_POST_PUBLISHED',
      actorUserId: userId,
      postId: result.id,
    });
    return result;
  }
}
