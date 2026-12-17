export abstract class PostLikeCommandPort {
  abstract add(postId: string, userId: string): Promise<void>;
}
