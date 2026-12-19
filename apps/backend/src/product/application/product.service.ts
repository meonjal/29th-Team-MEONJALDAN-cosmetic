import { Injectable } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import {
  InvalidProduct,
  productImageUpload,
  type AdminProductUseCase,
  type CreateProductCommand,
  type IssueProductImageCommand,
} from './index';
import {
  editProduct,
  editsContent,
  type ProductPatch,
  InvalidEdit,
} from '../domain/product-edit';
import { AdminProductQueryPort } from './outbound/admin-product-query.port';
import { ProductMissing } from './product.errors';
import { ProductTx } from './product.tx';
@Injectable()
export class ProductService implements AdminProductUseCase {
  constructor(
    private readonly tx: ProductTx,
    private readonly read: AdminProductQueryPort,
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
  async update(id: string, patch: ProductPatch) {
    const before = await this.read.detail(id);
    if (!before) throw new ProductMissing();
    const next = editProduct(before, patch);
    const hideOnly =
      (patch.status === 'INACTIVE' || patch.status === 'DISCONTINUED') &&
      !editsContent(patch);
    const activating = before.status !== 'ACTIVE' && next.status === 'ACTIVE';
    const existing = new Set(before.images.map((i) => i.id));
    await Promise.all(
      next.images.map(async (image, index) => {
        if (
          (activating || !existing.has(image.id)) &&
          !(await this.storage.exists(image.key))
        )
          throw new InvalidEdit(
            'images.' + index + '.objectKey',
            '업로드된 이미지를 찾을 수 없습니다.',
          );
      }),
    );
    return this.tx.update({ before, next, hideOnly });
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
