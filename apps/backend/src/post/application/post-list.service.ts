import { Injectable, Logger } from '@nestjs/common';
import {
  InvalidMedia,
  ReadPostMediaUseCase,
  validateAttachedFiles,
} from '../../post-media/application';
import {
  ReadProfilePhotosUseCase,
  InvalidPhotoKey,
  requireProfilePhotoOwner,
} from '../../user/application';
import { PostError } from '../domain/post';
import type {
  ListPostsUseCase,
  PostListQuery,
  PostSummary,
  PostListPosition,
} from './inbound/list-posts.usecase';
import {
  PostListQueryPort,
  type PostListRow,
} from './outbound/post-list-query.port';

function position(row: PostListRow): PostListPosition {
  return { at: row.at, postId: row.id };
}
function prepare(row: PostListRow) {
  const { author, profileKey, media, referencesValid } = row;
  if (!author || !referencesValid || !media.length || media.length > 5)
    throw new InvalidMedia();
  if (!author.profileImageUrl && profileKey)
    requireProfilePhotoOwner(author.id, profileKey);
  const files = media.map(({ objectKey, thumbnailObjectKey, mediaType }) => {
    if (!objectKey) throw new InvalidMedia();
    return { objectKey, thumbnailObjectKey, mediaType };
  });
  validateAttachedFiles(author.id, files);
  return { row, author, file: files[0] };
}
@Injectable()
export class PostListService implements ListPostsUseCase {
  constructor(
    private readonly query: PostListQueryPort,
    private readonly media: ReadPostMediaUseCase,
    private readonly photos: ReadProfilePhotosUseCase,
  ) {}
  async list(query: PostListQuery) {
    const { items, next } = await this.page(query);
    return { items: items.map((item) => item.post), next };
  }
  async bookmarks(query: Omit<PostListQuery, 'scope'>) {
    const { items, next } = await this.page({
      ...query,
      scope: { kind: 'BOOKMARK' },
    });
    return {
      items: items.map(({ at, post }) => ({
        postId: post.id,
        bookmarkedAt: at,
        status: 'AVAILABLE' as const,
        post,
      })),
      next,
    };
  }
  private async page(query: PostListQuery) {
    const valid: ReturnType<typeof prepare>[] = [];
    let after = query.after;
    // 정상 페이지는 한 번 조회한다. 손상된 참조가 있으면 마지막 검사 위치부터 보충한다.
    while (valid.length <= query.limit) {
      const rows = await this.query.find({ ...query, after });
      if (!rows)
        throw new PostError(
          'POST_LIST_TARGET_NOT_FOUND',
          '게시글 목록의 조회 대상을 찾을 수 없습니다.',
        );
      for (const row of rows) {
        try {
          valid.push(prepare(row));
        } catch (error) {
          if (!(
            error instanceof InvalidMedia || error instanceof InvalidPhotoKey
          ))
            throw error;
          Logger.error(
            '게시글 목록의 첨부 또는 참조 무결성 위반: ' + row.id,
            'PostListService',
          );
        }
        if (valid.length > query.limit) break;
      }
      if (rows.length <= query.limit) break;
      after = position(rows[rows.length - 1]);
    }
    const next =
      valid.length > query.limit ? position(valid[query.limit - 1].row) : null;
    const profiles = new Map<string, Promise<string[]>>();
    const items = await Promise.all(
      valid.slice(0, query.limit).map(async ({ row, author, file }) => {
        const {
          id,
          profileKey,
          media,
          createdAt,
          likeCount,
          commentCount,
          viewer,
          at,
        } = row;
        if (
          !author.profileImageUrl &&
          profileKey &&
          !profiles.has(profileKey)
        ) {
          profiles.set(
            profileKey,
            this.photos.readUrls(author.id, [profileKey]),
          );
        }
        const [urls, photo] = await Promise.all([
          this.media.read(author.id, [file]),
          profileKey ? profiles.get(profileKey) : undefined,
        ]);
        const cover = media[0];
        const post: PostSummary = {
          id,
          createdAt,
          likeCount,
          commentCount,
          viewer,
          mediaCount: media.length,
          author: {
            ...author,
            profileImageUrl: author.profileImageUrl ?? photo?.[0] ?? null,
          },
          coverMedia: {
            id: cover.id,
            mediaType: cover.mediaType,
            width: cover.width,
            height: cover.height,
            durationMs: cover.durationMs,
            ...urls[0],
          },
        };
        return { at, post };
      }),
    );
    return { items, next };
  }
}
