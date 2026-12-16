export type PutObjectInput = {
  readonly key: string;
  readonly contentType: string;
  readonly contentLength: number;
};
export abstract class ObjectStoragePort {
  abstract readUpload(object: PutObjectInput): Promise<Buffer | null>;
  abstract writeObject(
    key: string,
    contentType: string,
    data: Buffer,
  ): Promise<void>;
  abstract deleteObject(key: string): Promise<void>;
  abstract exists(key: string): Promise<boolean>;
  abstract presignGet(key: string, expiresIn: number): Promise<string>;
  abstract presignPut(
    object: PutObjectInput,
    expiresInSeconds: number,
  ): Promise<string>;
}
export class StorageUnavailable extends Error {}
export class ObjectMismatch extends Error {}
