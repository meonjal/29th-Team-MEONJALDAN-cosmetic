import type {
  CreateProductCommand,
  ProductResult,
  IssueProductImageCommand,
  ProductUploadResult,
} from './dto/create-product.dto';
export abstract class AdminProductUseCase {
  abstract issueUpload(
    command: IssueProductImageCommand,
  ): Promise<ProductUploadResult>;
  abstract create(command: CreateProductCommand): Promise<ProductResult>;
}
