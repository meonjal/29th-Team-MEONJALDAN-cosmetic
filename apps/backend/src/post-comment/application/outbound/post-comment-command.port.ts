import type { StoredComment, PostComment } from '../../domain/post-comment';
export abstract class PostCommentCommandPort {
  abstract save(comment: PostComment): Promise<{ id: string; createdAt: Date }>;
  abstract lock(
    postId: string,
    commentId: string,
    userId: string,
  ): Promise<StoredComment | undefined>;
  abstract edit(
    id: string,
    content: string,
  ): Promise<{ version: number; editedAt: Date }>;
  abstract erase(id: string): Promise<void>;
}
