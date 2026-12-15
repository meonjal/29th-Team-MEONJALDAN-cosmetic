import { brandName, brandOrder } from '../../../domain/brand';

export class CreateBrandCommand {
  readonly name: string;
  readonly sortOrder: number;

  constructor(name: string, sortOrder = 1000) {
    this.name = brandName(name);
    this.sortOrder = brandOrder(sortOrder);
  }
}
export type BrandResult = { id: string; name: string; sortOrder: number };
