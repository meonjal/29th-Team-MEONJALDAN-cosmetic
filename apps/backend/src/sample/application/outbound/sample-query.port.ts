import type { GetSampleResult } from '../inbound/dto/get-sample.dto';

export abstract class SampleQueryPort {
  abstract findById(id: string): Promise<GetSampleResult | null>;
}
