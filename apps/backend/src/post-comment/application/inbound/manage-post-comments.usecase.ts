export type TargetComment = {
  postId: string;
  commentId: string;
  userId: string;
};
export type EditComment = TargetComment & {
  content: string;
  expectedVersion: number;
};
export type EditedComment = {
  id: string;
  content: string;
  version: number;
  editedAt: Date | null;
};
export abstract class UpdatePostCommentUseCase {
  abstract update(command: EditComment): Promise<EditedComment>;
}
export abstract class DeletePostCommentUseCase {
  abstract delete(command: TargetComment): Promise<void>;
}
export type CommentPosition = { at: string; id: string };
export type CommentPageQuery = {
  postId: string;
  viewerId: string;
  after?: CommentPosition;
  limit: number;
};
export type CommentItem = EditedComment & {
  createdAt: Date;
  author: {
    id: string;
    nickname: string | null;
    profileImageUrl: string | null;
    isPostAuthor: boolean;
  };
  viewer: { isAuthor: boolean };
};
export abstract class ListPostCommentsUseCase {
  abstract list(
    query: CommentPageQuery,
  ): Promise<{ items: CommentItem[]; next: CommentPosition | null }>;
}
