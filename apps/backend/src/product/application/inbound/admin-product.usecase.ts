import type { ProductPatch } from '../../domain/product-edit';
import type {
  CreateProductCommand,
  ProductResult,
  IssueProductImageCommand,
  ProductUploadResult,
} from './dto/create-product.dto';
export type ProductEditResult = {
  id: string;
  version: string;
  updatedAt: string;
};
export abstract class AdminProductUseCase {
  abstract issueUpload(
    command: IssueProductImageCommand,
  ): Promise<ProductUploadResult>;
  abstract update(id: string, patch: ProductPatch): Promise<ProductEditResult>;
  abstract create(command: CreateProductCommand): Promise<ProductResult>;
}
