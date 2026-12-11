import { interestName, interestOrder } from '../../../domain/interest';

export class CreateInterestCommand {
  readonly name: string;
  readonly sortOrder: number;

  constructor(name: string, sortOrder = 1000) {
    this.name = interestName(name);
    this.sortOrder = interestOrder(sortOrder);
  }
}
export type InterestResult = { id: string; name: string; sortOrder: number };
