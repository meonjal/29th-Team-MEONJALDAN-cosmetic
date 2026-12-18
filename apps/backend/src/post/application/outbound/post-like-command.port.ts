export abstract class PostLikeCommandPort {
  abstract add(postId: string, userId: string): Promise<boolean>;
  abstract remove(postId: string, userId: string): Promise<boolean>;
}
