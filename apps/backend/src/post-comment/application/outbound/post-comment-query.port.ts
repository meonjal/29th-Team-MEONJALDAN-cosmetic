import type {
  CommentItem,
  CommentPageQuery,
} from '../inbound/manage-post-comments.usecase';
export type CommentRow = CommentItem & {
  at: string;
  profileKey: string | null;
};
export abstract class PostCommentQueryPort {
  abstract find(query: CommentPageQuery): Promise<CommentRow[] | null>;
}
