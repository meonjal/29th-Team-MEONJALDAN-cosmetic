import {
  PutObjectCommand,
  HeadObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  S3ServiceException,
  S3Client,
  type S3ClientConfig,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  type PutObjectInput,
  ObjectStoragePort,
  ObjectMismatch,
  StorageUnavailable,
} from '../application/outbound/object-storage.port';

export function setting(key: string) {
  const value = process.env[key]?.trim();
  if (!value) throw new StorageUnavailable();
  return value;
}

export abstract class S3CompatibleAdapter implements ObjectStoragePort {
  private target?: { client: S3Client; bucket: string };
  protected abstract settings(): { config: S3ClientConfig; bucket: string };
  async presignPut(object: PutObjectInput, expiresInSeconds: number) {
    try {
      const { client, bucket } = this.connection();
      return await getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: object.key,
          ContentType: object.contentType,
          ContentLength: object.contentLength,
        }),
        {
          expiresIn: expiresInSeconds,
          signableHeaders: new Set(['content-type', 'content-length']),
        },
      );
    } catch {
      throw new StorageUnavailable();
    }
  }
  private connection() {
    if (!this.target) {
      const { config, bucket } = this.settings();
      this.target = {
        client: new S3Client({
          ...config,
          requestChecksumCalculation: 'WHEN_REQUIRED',
        }),
        bucket,
      };
    }
    return this.target;
  }
  async readUpload(object: PutObjectInput) {
    try {
      const { client, bucket } = this.connection();
      const { Body, ContentLength, ContentType } = await client.send(
        new GetObjectCommand({ Bucket: bucket, Key: object.key }),
        { abortSignal: AbortSignal.timeout(30000) },
      );
      if (!Body) throw new StorageUnavailable();
      if (
        ContentLength !== object.contentLength ||
        ContentType !== object.contentType
      ) {
        if ('destroy' in Body) Body.destroy();
        throw new ObjectMismatch();
      }
      const data = await Body.transformToByteArray();
      if (data.byteLength !== object.contentLength) throw new ObjectMismatch();
      return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
    } catch (error) {
      if (error instanceof ObjectMismatch) throw error;
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      )
        return null;
      throw new StorageUnavailable();
    }
  }
  async writeObject(key: string, contentType: string, data: Buffer) {
    try {
      const { client, bucket } = this.connection();
      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: key,
          ContentType: contentType,
          Body: data,
        }),
        { abortSignal: AbortSignal.timeout(30000) },
      );
    } catch {
      throw new StorageUnavailable();
    }
  }
  async deleteObject(key: string) {
    try {
      const { client, bucket } = this.connection();
      await client.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
    } catch {
      throw new StorageUnavailable();
    }
  }
  async exists(key: string) {
    try {
      const { client, bucket } = this.connection();
      await client.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
      return true;
    } catch (error) {
      if (
        error instanceof S3ServiceException &&
        error.$metadata.httpStatusCode === 404
      )
        return false;
      throw new StorageUnavailable();
    }
  }
  async presignGet(key: string, expiresIn: number) {
    try {
      const { client, bucket } = this.connection();
      return await getSignedUrl(
        client,
        new GetObjectCommand({ Bucket: bucket, Key: key }),
        { expiresIn },
      );
    } catch {
      throw new StorageUnavailable();
    }
  }
  onModuleDestroy() {
    this.target?.client.destroy();
  }
}
