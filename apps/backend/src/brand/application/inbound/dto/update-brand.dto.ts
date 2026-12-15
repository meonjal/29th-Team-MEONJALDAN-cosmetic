import { brandName, brandOrder, InvalidBrand } from '../../../domain/brand';
import { requireBrandId } from './delete-brand.dto';

export class UpdateBrandCommand {
  readonly id: string;
  readonly name?: string;
  readonly sortOrder?: number;
  constructor(id: string, name?: string, sortOrder?: number) {
    this.id = requireBrandId(id);
    if (name === undefined && sortOrder === undefined)
      throw new InvalidBrand('수정할 필드를 지정하세요.');
    if (name !== undefined) this.name = brandName(name);
    if (sortOrder !== undefined) this.sortOrder = brandOrder(sortOrder);
  }
}
