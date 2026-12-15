import type { Sample } from '../../domain/sample';

export abstract class SampleCommandPort {
  abstract insert(sample: Sample): Promise<void>;
}
