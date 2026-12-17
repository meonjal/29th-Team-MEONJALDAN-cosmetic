export class LikePostCommand {
  constructor(
    readonly postId: string,
    readonly userId: string,
  ) {}
}
export abstract class LikePostUseCase {
  abstract like(command: LikePostCommand): Promise<void>;
  abstract unlike(command: LikePostCommand): Promise<void>;
}
