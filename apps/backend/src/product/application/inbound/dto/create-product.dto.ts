import { Product, type ProductInput } from '../../../domain/product';
export class CreateProductCommand {
  readonly product: Product;
  constructor(input: ProductInput) {
    this.product = Product.register(input);
  }
}
export type ProductResult = Readonly<Product>;

export class IssueProductImageCommand {
  constructor(
    readonly contentType: string,
    readonly contentLength: number,
  ) {}
}
export type ProductUploadResult = {
  objectKey: string;
  uploadUrl: string;
  expiresInSeconds: number;
};
