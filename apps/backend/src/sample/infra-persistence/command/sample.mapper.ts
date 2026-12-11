import type { Sample } from '../../domain/sample';
import type { SampleEntity } from './sample.entity';

export class SampleMapper {
  static toEntity(sample: Sample): SampleEntity {
    return { id: sample.id, name: sample.name };
  }
}
