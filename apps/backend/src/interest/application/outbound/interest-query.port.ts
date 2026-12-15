import type { InterestResult } from '../inbound/dto/create-interest.dto';
export abstract class InterestQueryPort {
  abstract list(
    offset: number,
    limit: number,
  ): Promise<{ items: InterestResult[]; total: number }>;
}
