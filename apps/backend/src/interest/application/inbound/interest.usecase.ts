import type { InterestResult } from './dto/create-interest.dto';
export abstract class InterestUseCase {
  abstract list(
    offset: number,
    limit: number,
  ): Promise<{ items: InterestResult[]; total: number }>;
}
