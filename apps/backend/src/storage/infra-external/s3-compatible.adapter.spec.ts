import { S3CompatibleAdapter } from './s3-compatible.adapter';

it('호출자가 정한 객체 키와 콘텐츠 형식으로 PUT·GET URL을 발급한다', async () => {
  class TestAdapter extends S3CompatibleAdapter {
    protected settings() {
      return {
        bucket: 'test-objects',
        config: {
          region: 'us-east-1',
          credentials: {
            accessKeyId: 'testing',
            secretAccessKey: 'testing-secret',
          },
        },
      };
    }
  }
  const adapter = new TestAdapter();
  const object = {
    key: 'reports/monthly.csv',
    contentType: 'text/csv',
    contentLength: 12,
  };
  try {
    const put = new URL(await adapter.presignPut(object, 90));
    const get = new URL(await adapter.presignGet(object.key, 60));
    expect([put.pathname, get.pathname]).toEqual([
      '/reports/monthly.csv',
      '/reports/monthly.csv',
    ]);
    expect(put.searchParams.get('X-Amz-Expires')).toBe('90');
    expect(get.searchParams.get('X-Amz-Expires')).toBe('60');
  } finally {
    adapter.onModuleDestroy();
  }
});
