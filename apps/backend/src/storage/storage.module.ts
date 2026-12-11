import { Module } from '@nestjs/common';
import { ObjectStoragePort } from './application/outbound/object-storage.port';
import { R2StorageAdapter } from './infra-external/r2-storage.adapter';
import { S3StorageAdapter } from './infra-external/s3-storage.adapter';
export function createStorageAdapter(
  provider = process.env.STORAGE_PROVIDER?.trim() || 'r2',
) {
  if (provider === 'r2') return new R2StorageAdapter();
  if (provider === 's3') return new S3StorageAdapter();
  throw new Error('STORAGE_PROVIDER는 r2 또는 s3여야 합니다.');
}
@Module({
  providers: [
    { provide: ObjectStoragePort, useFactory: () => createStorageAdapter() },
  ],
  exports: [ObjectStoragePort],
})
export class StorageModule {}
