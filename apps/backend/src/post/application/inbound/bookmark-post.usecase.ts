export class BookmarkPostCommand {
  constructor(
    readonly postId: string,
    readonly userId: string,
  ) {}
}
export abstract class BookmarkPostUseCase {
  abstract bookmark(command: BookmarkPostCommand): Promise<void>;
  abstract unbookmark(command: BookmarkPostCommand): Promise<void>;
}
