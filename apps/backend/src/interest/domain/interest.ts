export class InvalidInterest extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export type InterestFields = { name: string; sortOrder: number };
export type InterestProps = InterestFields & { id: string };

export function interestName(value: string): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.includes('\0') || Array.from(name).length > 40)
    throw new InvalidInterest('관심사 이름은 1~40자여야 합니다.', 'name');
  return name;
}

export function interestOrder(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 2147483647)
    throw new InvalidInterest(
      '표시 순서는 0 이상의 32비트 정수여야 합니다.',
      'sortOrder',
    );
  return value;
}

export class Interest {
  readonly id: string;
  readonly name: string;
  readonly sortOrder: number;

  private constructor(props: InterestProps) {
    this.id = props.id;
    this.name = interestName(props.name);
    this.sortOrder = interestOrder(props.sortOrder);
  }

  static register(props: InterestProps) {
    return new Interest(props);
  }
  static reconstitute(props: InterestProps) {
    return new Interest(props);
  }

  revise(changes: Partial<InterestFields>) {
    const name =
      changes.name === undefined ? this.name : interestName(changes.name);
    const sortOrder =
      changes.sortOrder === undefined
        ? this.sortOrder
        : interestOrder(changes.sortOrder);
    this.apply({ name, sortOrder });
  }

  private apply(fields: InterestFields) {
    Object.assign(this, fields);
  }
}
