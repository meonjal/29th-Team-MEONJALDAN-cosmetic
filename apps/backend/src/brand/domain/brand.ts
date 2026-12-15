export class InvalidBrand extends Error {
  constructor(
    message: string,
    readonly field?: string,
  ) {
    super(message);
  }
}

export type BrandFields = { name: string; sortOrder: number };
export type BrandProps = BrandFields & { id: string };

export function brandName(value: string): string {
  const name = typeof value === 'string' ? value.trim() : '';
  if (!name || name.includes('\0') || Array.from(name).length > 40)
    throw new InvalidBrand('브랜드 이름은 1~40자여야 합니다.', 'name');
  return name;
}

export function brandOrder(value: number): number {
  if (!Number.isInteger(value) || value < 0 || value > 2147483647)
    throw new InvalidBrand(
      '표시 순서는 0 이상의 32비트 정수여야 합니다.',
      'sortOrder',
    );
  return value;
}

export class Brand {
  readonly id: string;
  readonly name: string;
  readonly sortOrder: number;

  private constructor(props: BrandProps) {
    this.id = props.id;
    this.name = brandName(props.name);
    this.sortOrder = brandOrder(props.sortOrder);
  }

  static register(props: BrandProps) {
    return new Brand(props);
  }
  static reconstitute(props: BrandProps) {
    return new Brand(props);
  }

  revise(changes: Partial<BrandFields>) {
    const name =
      changes.name === undefined ? this.name : brandName(changes.name);
    const sortOrder =
      changes.sortOrder === undefined
        ? this.sortOrder
        : brandOrder(changes.sortOrder);
    this.apply({ name, sortOrder });
  }

  private apply(fields: BrandFields) {
    Object.assign(this, fields);
  }
}
