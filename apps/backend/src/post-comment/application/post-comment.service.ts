import { Injectable } from '@nestjs/common';
import {
  ReadProfilePhotosUseCase,
  requireProfilePhotoOwner,
  InvalidPhotoKey,
} from '../../user/application';
import { PostCommentError } from '../domain/post-comment';
import type {
  CommentPageQuery,
  ListPostCommentsUseCase,
} from './inbound/manage-post-comments.usecase';
import { PostCommentQueryPort } from './outbound/post-comment-query.port';

@Injectable()
export class PostCommentService implements ListPostCommentsUseCase {
  constructor(
    private readonly comments: PostCommentQueryPort,
    private readonly photos: ReadProfilePhotosUseCase,
  ) {}
  async list(query: CommentPageQuery) {
    const rows = await this.comments.find(query);
    if (!rows)
      throw new PostCommentError(
        'POST_NOT_FOUND',
        '게시글을 찾을 수 없습니다.',
      );
    const last = rows[query.limit - 1];
    const next =
      rows.length > query.limit ? { at: last.at, id: last.id } : null;
    const photos = new Map<string, Promise<string[]>>();
    const items = await Promise.all(
      rows
        .slice(0, query.limit)
        .map(
          async ({
            id,
            createdAt,
            editedAt,
            content,
            version,
            author,
            viewer,
            profileKey,
          }) => {
            let profileImageUrl = author.profileImageUrl;
            if (!profileImageUrl && profileKey) {
              try {
                requireProfilePhotoOwner(author.id, profileKey);
                const urls =
                  photos.get(profileKey) ??
                  this.photos.readUrls(author.id, [profileKey]);
                photos.set(profileKey, urls);
                profileImageUrl = (await urls)[0] ?? null;
              } catch (error) {
                if (!(error instanceof InvalidPhotoKey)) throw error;
              }
            }
            return {
              id,
              createdAt,
              editedAt,
              content,
              version,
              author: { ...author, profileImageUrl },
              viewer,
            };
          },
        ),
    );
    return { items, next };
  }
}
