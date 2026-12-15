export abstract class ProfilePhotosUseCase {
  abstract deletePhoto(userId: string, key: string): Promise<void>;
  abstract verifyUploaded(
    userId: string,
    keys: readonly string[],
  ): Promise<void>;
  abstract readUrls(userId: string, keys: readonly string[]): Promise<string[]>;
}
