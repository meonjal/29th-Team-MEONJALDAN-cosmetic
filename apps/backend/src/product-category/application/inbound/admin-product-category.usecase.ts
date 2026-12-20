import type { CategoryFields } from '../../domain/product-category';
export type CategoryPatch = Partial<CategoryFields> & { version: string };
import type {
  CreateProductCategoryCommand,
  ProductCategoryResult,
} from './dto/create-product-category.dto';
export abstract class AdminProductCategoryUseCase {
  abstract create(
    command: CreateProductCategoryCommand,
  ): Promise<ProductCategoryResult>;
  abstract list(): Promise<ProductCategoryResult[]>;
  abstract update(
    id: string,
    patch: CategoryPatch,
  ): Promise<{ id: string; version: string }>;
  abstract remove(id: string, version: string): Promise<void>;
}
