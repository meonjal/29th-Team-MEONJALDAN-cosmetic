import type { BrandSearch } from '../inbound/brand.usecase';
import type { BrandResult } from '../inbound/dto/create-brand.dto';
export abstract class BrandQueryPort {
  abstract search(search: BrandSearch): Promise<BrandResult[]>;
}
