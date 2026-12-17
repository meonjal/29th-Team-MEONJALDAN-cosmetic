import type { PostComment } from '../../domain/post-comment';
export abstract class PostCommentCommandPort {
  abstract save(comment: PostComment): Promise<{ id: string; createdAt: Date }>;
}
