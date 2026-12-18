import type { PostDetail } from './get-post-detail.usecase';

export type PostFeedScope =
  | { kind: 'LATEST' }
  | { kind: 'FOLLOWING' }
  | { kind: 'TOPIC' | 'AUTHOR' | 'BRAND'; id: string };
export type PostListScope = PostFeedScope | { kind: 'BOOKMARK' };

export type PostListPosition = { at: string; postId: string };
export type PostListQuery = {
  scope: PostListScope;
  viewerId: string;
  limit: number;
  after?: PostListPosition;
};
export type PostSummary = Pick<
  PostDetail,
  'id' | 'author' | 'likeCount' | 'commentCount'
> & {
  createdAt: string;
  mediaCount: number;
  coverMedia: PostDetail['media'][number];
  viewer: Omit<PostDetail['viewer'], 'isFollowingAuthor'>;
};
export type PostBookmarkSummary = {
  postId: string;
  bookmarkedAt: string;
} & (
  { status: 'AVAILABLE'; post: PostSummary } | { status: 'DELETED'; post: null }
);
export type PostPage<T> = { items: T[]; next: PostListPosition | null };
export abstract class ListPostsUseCase {
  abstract list(
    query: PostListQuery & { scope: PostFeedScope },
  ): Promise<PostPage<PostSummary>>;
  abstract bookmarks(
    query: Omit<PostListQuery, 'scope'>,
  ): Promise<PostPage<PostBookmarkSummary>>;
}
