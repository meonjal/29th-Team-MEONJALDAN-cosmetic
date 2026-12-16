import type {
  CreateProductCategoryCommand,
  ProductCategoryResult,
} from './dto/create-product-category.dto';
export abstract class AdminProductCategoryUseCase {
  abstract create(
    command: CreateProductCategoryCommand,
  ): Promise<ProductCategoryResult>;
  abstract list(): Promise<ProductCategoryResult[]>;
}
