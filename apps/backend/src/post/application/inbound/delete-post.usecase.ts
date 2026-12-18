export abstract class DeletePostUseCase {
  abstract delete(postId: string, userId: string): Promise<void>;
}
