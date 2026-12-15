import { ApiHttpException } from '../app/http/error-response';

import { Database } from '../app/persistence.module';
import { ReadyController } from './ready.controller';

describe('ReadyController', () => {
  it('returns 503 without disclosing database errors', async () => {
    const database = new Database();
    jest
      .spyOn(database, 'isReady')
      .mockRejectedValue(new Error('private connection details'));
    await expect(new ReadyController(database).getReadiness()).rejects.toEqual(
      new ApiHttpException(
        503,
        'DATABASE_UNAVAILABLE',
        'DB 연결이 필요합니다.',
      ),
    );
  });
});
