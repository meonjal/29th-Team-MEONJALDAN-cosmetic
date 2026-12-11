export type PutObjectInput = {
  readonly key: string;
  readonly contentType: string;
  readonly contentLength: number;
};
export abstract class ObjectStoragePort {
  abstract deleteObject(key: string): Promise<void>;
  abstract exists(key: string): Promise<boolean>;
  abstract presignGet(key: string, expiresIn: number): Promise<string>;
  abstract presignPut(
    object: PutObjectInput,
    expiresInSeconds: number,
  ): Promise<string>;
}
export class StorageUnavailable extends Error {}
