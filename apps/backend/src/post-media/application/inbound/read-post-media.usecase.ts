export type AttachedFile = {
  mediaType: 'IMAGE' | 'VIDEO';
  objectKey: string;
  thumbnailObjectKey: string | null;
};
export abstract class ReadPostMediaUseCase {
  abstract read(
    userId: string,
    files: readonly AttachedFile[],
  ): Promise<{ url: string; thumbnailUrl: string | null }[]>;
}
