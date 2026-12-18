import type { PostListQuery, PostSummary } from '../inbound/list-posts.usecase';
import type { PostDetailRow } from './post-detail-query.port';

type PostListContent = Omit<
  PostSummary,
  'id' | 'coverMedia' | 'mediaCount' | 'author'
> & {
  author: PostSummary['author'] | null;
  profileKey: string | null;
  media: PostDetailRow['media'];
  referencesValid: boolean;
};
export type PostListRow = {
  id: string;
  at: string;
  post: PostListContent | null;
};
export abstract class PostListQueryPort {
  // null은 조회 대상이 없을 때, 빈 배열은 게시글이 없을 때 반환한다.
  abstract find(query: PostListQuery): Promise<PostListRow[] | null>;
}
