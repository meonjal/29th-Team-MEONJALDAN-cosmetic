import { S3CompatibleAdapter, setting } from './s3-compatible.adapter';
export class S3StorageAdapter extends S3CompatibleAdapter {
  protected settings() {
    return {
      bucket: setting('S3_BUCKET'),
      config: { region: setting('AWS_REGION') },
    };
  }
}
