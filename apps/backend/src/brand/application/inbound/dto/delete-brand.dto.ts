import { isUUID } from 'class-validator';
import { InvalidBrand } from '../../../domain/brand';

export function requireBrandId(id: string): string {
  if (!isUUID(id, '4'))
    throw new InvalidBrand('브랜드 ID 형식이 올바르지 않습니다.', 'id');
  return id;
}

export class DeleteBrandCommand {
  readonly id: string;
  constructor(id: string) {
    this.id = requireBrandId(id);
  }
}
