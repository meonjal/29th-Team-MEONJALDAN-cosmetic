import type { BrandResult } from './dto/create-brand.dto';
export type BrandPosition = Pick<BrandResult, 'sortOrder' | 'id'>;
export type BrandSearch = {
  query: string;
  after?: BrandPosition;
  fetchLimit: number;
};
export abstract class BrandUseCase {
  abstract search(search: BrandSearch): Promise<BrandResult[]>;
}
