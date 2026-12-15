import { Injectable } from '@nestjs/common';
import type {
  AdminInterestUseCase,
  InterestUseCase,
  CreateInterestCommand,
  UpdateInterestCommand,
  DeleteInterestCommand,
} from './index';
import { InterestTx } from './interest.tx';
import { InterestQueryPort } from './outbound/interest-query.port';

@Injectable()
export class InterestService implements AdminInterestUseCase, InterestUseCase {
  constructor(
    private readonly tx: InterestTx,
    private readonly queries: InterestQueryPort,
  ) {}
  list(offset: number, limit: number) {
    return this.queries.list(offset, limit);
  }
  create(command: CreateInterestCommand) {
    return this.tx.create(command);
  }
  update(command: UpdateInterestCommand) {
    return this.tx.update(command);
  }
  remove(command: DeleteInterestCommand) {
    return this.tx.remove(command);
  }
}
