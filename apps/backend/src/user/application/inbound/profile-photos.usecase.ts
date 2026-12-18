export abstract class ReadProfilePhotosUseCase {
  abstract readUrls(userId: string, keys: readonly string[]): Promise<string[]>;
}
export abstract class ProfilePhotosUseCase extends ReadProfilePhotosUseCase {
  abstract deletePhoto(userId: string, key: string): Promise<void>;
  abstract verifyUploaded(
    userId: string,
    keys: readonly string[],
  ): Promise<void>;
}
