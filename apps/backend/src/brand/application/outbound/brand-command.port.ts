import type { Brand } from '../../domain/brand';

export abstract class BrandCommandPort {
  abstract insert(brand: Brand): Promise<void>;
  abstract findForUpdate(id: string): Promise<Brand | null>;
  abstract save(brand: Brand): Promise<void>;
  abstract remove(id: string): Promise<boolean>;
}
