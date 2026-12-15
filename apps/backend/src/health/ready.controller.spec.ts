import { ServiceUnavailableException } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { ReadyController } from './ready.controller';

describe('ReadyController', () => {
  it('returns 503 without disclosing database errors', async () => {
    const database = new DatabaseService();
    jest
      .spyOn(database, 'isReady')
      .mockRejectedValue(new Error('private connection details'));
    await expect(new ReadyController(database).getReadiness()).rejects.toEqual(
      new ServiceUnavailableException(),
    );
  });
});
