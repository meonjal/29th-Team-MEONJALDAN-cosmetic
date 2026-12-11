import type { RegisterSampleProps } from './sample.props';

export class Sample {
  private constructor(
    public readonly id: string,
    public readonly name: string,
  ) {
    if (!id || !name.trim())
      throw new Error('샘플 식별자와 이름이 필요합니다.');
  }

  static register({ id, name }: RegisterSampleProps): Sample {
    return new Sample(id, name);
  }

  static reconstitute({ id, name }: RegisterSampleProps): Sample {
    return new Sample(id, name);
  }
}
