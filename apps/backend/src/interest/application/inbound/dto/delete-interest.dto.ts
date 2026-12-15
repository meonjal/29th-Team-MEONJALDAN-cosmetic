import { isUUID } from 'class-validator';
import { InvalidInterest } from '../../../domain/interest';

export function requireInterestId(id: string): string {
  if (!isUUID(id, '4'))
    throw new InvalidInterest('관심사 ID 형식이 올바르지 않습니다.', 'id');
  return id;
}

export class DeleteInterestCommand {
  readonly id: string;
  constructor(id: string) {
    this.id = requireInterestId(id);
  }
}
