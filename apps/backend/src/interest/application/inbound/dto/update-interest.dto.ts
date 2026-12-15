import {
  interestName,
  interestOrder,
  InvalidInterest,
} from '../../../domain/interest';
import { requireInterestId } from './delete-interest.dto';

export class UpdateInterestCommand {
  readonly id: string;
  readonly name?: string;
  readonly sortOrder?: number;
  constructor(id: string, name?: string, sortOrder?: number) {
    this.id = requireInterestId(id);
    if (name === undefined && sortOrder === undefined)
      throw new InvalidInterest('수정할 필드를 지정하세요.');
    if (name !== undefined) this.name = interestName(name);
    if (sortOrder !== undefined) this.sortOrder = interestOrder(sortOrder);
  }
}
