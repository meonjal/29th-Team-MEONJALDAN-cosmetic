import { S3CompatibleAdapter, setting } from './s3-compatible.adapter';
import { StorageUnavailable } from '../application/outbound/object-storage.port';
export class R2StorageAdapter extends S3CompatibleAdapter {
  protected settings() {
    const account = setting('R2_ACCOUNT_ID');
    if (!/^[0-9a-f]{32}$/i.test(account)) throw new StorageUnavailable();
    return {
      bucket: setting('R2_BUCKET'),
      config: {
        region: 'auto',
        endpoint: `https://${account}.r2.cloudflarestorage.com`,
        forcePathStyle: true,
        credentials: {
          accessKeyId: setting('R2_ACCESS_KEY_ID'),
          secretAccessKey: setting('R2_SECRET_ACCESS_KEY'),
        },
      },
    };
  }
}
