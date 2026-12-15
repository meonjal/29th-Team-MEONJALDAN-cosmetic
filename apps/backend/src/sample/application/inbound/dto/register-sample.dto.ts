import { InvalidSampleInput } from '../sample.errors';

export class RegisterSampleCommand {
  readonly name: string;

  constructor(name: string) {
    this.name = typeof name === 'string' ? name.trim() : '';
    if (
      !this.name ||
      Array.from(this.name).length > 100 ||
      this.name.includes('\0')
    ) {
      throw new InvalidSampleInput('샘플 이름은 1~100자로 입력하세요.', 'name');
    }
  }
}

export type RegisterSampleResult = { id: string };
