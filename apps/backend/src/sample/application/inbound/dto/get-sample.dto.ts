import { isUUID } from 'class-validator';
import { InvalidSampleInput } from '../sample.errors';

export class GetSampleCommand {
  constructor(readonly id: string) {
    if (!isUUID(id, '4'))
      throw new InvalidSampleInput('잘못된 샘플 ID입니다.', 'id');
  }
}

export type GetSampleResult = { id: string; name: string };
