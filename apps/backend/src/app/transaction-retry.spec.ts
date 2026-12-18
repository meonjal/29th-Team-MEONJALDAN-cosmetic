import { DatabaseError } from 'pg';
import { retryAborted } from './transaction-retry';

it.each([
  ['40001', 3],
  ['40P01', 3],
  ['55P03', 1],
  ['57014', 1],
  ['23505', 1],
  ['08006', 1],
])('SQLSTATE %s의 최대 시도 횟수', async (code, attempts) => {
  const cause = new DatabaseError('db error', 0, 'error');
  cause.code = code;
  const error = new Error('query', { cause });
  const run = jest.fn().mockRejectedValue(error);
  await expect(retryAborted(run)).rejects.toBe(error);
  expect(run).toHaveBeenCalledTimes(attempts);
});
