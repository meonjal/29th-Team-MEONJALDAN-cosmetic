import { ApiHttpException } from '../../app/http/error-response';
import { createHash } from 'node:crypto';
import { isUUID } from 'class-validator';
import type { BrandPosition } from '../application';

function queryHash(query: string) {
  return createHash('sha256').update(query).digest('base64url');
}
export function encodeBrandCursor(position: BrandPosition, query: string) {
  return Buffer.from(
    JSON.stringify([position.sortOrder, position.id, queryHash(query)]),
  ).toString('base64url');
}
export function decodeBrandCursor(
  cursor: string,
  query: string,
): BrandPosition {
  const invalid = new ApiHttpException(
    400,
    'BRAND_CURSOR_INVALID',
    '브랜드 검색 커서가 올바르지 않습니다.',
    { cursor: ['브랜드 검색 커서가 올바르지 않습니다.'] },
  );
  const bytes = Buffer.from(cursor, 'base64url');
  if (bytes.toString('base64url') !== cursor) throw invalid;
  let value: unknown;
  try {
    value = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw invalid;
  }
  if (!Array.isArray(value) || value.length !== 3) throw invalid;
  const [sortOrder, id, hash] = value;
  if (
    !Number.isInteger(sortOrder) ||
    sortOrder < 0 ||
    sortOrder > 2147483647 ||
    typeof id !== 'string' ||
    !isUUID(id) ||
    hash !== queryHash(query)
  )
    throw invalid;
  return { sortOrder, id };
}
