export class CreatePostCommentCommand {
  constructor(
    readonly postId: string,
    readonly userId: string,
    readonly content: string,
  ) {}
}
export type CreatedPostComment = { id: string; createdAt: Date };
export abstract class CreatePostCommentUseCase {
  abstract create(
    command: CreatePostCommentCommand,
  ): Promise<CreatedPostComment>;
}
