import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import {
  InvalidProduct,
  productImageUpload,
  type AdminProductUseCase,
  type CreateProductCommand,
  type IssueProductImageCommand,
} from './index';
import { ProductTx } from './product.tx';
@Injectable()
export class ProductService implements AdminProductUseCase {
  constructor(
    private readonly tx: ProductTx,
    private readonly storage: ObjectStoragePort,
  ) {}
  async issueUpload(command: IssueProductImageCommand) {
    const object = productImageUpload(
      command.contentType,
      command.contentLength,
    );
    const expiresInSeconds = 300;
    const uploadUrl = await this.storage.presignPut(object, expiresInSeconds);
    return { objectKey: object.key, uploadUrl, expiresInSeconds };
  }
  async create(command: CreateProductCommand) {
    const uploaded = await Promise.all(
      command.product.images.map((image) =>
        this.storage.exists(image.objectKey),
      ),
    );
    if (uploaded.includes(false))
      throw new InvalidProduct('업로드되지 않은 상품 이미지입니다.');
    return this.tx.create(command);
  }
}
