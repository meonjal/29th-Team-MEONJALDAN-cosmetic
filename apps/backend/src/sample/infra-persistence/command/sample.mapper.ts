import type { Sample } from '../../domain/sample';
import type { samples } from '../../../app/schema';

export class SampleMapper {
  static toEntity(sample: Sample): typeof samples.$inferInsert {
    return { id: sample.id, name: sample.name };
  }
}
