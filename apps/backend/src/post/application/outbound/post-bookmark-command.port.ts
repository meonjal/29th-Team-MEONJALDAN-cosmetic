export abstract class PostBookmarkCommandPort {
  abstract add(userId: string, postId: string): Promise<void>;
  abstract remove(userId: string, postId: string): Promise<void>;
}
