export abstract class PostBookmarkCommandPort {
  abstract add(userId: string, postId: string): Promise<void>;
}
