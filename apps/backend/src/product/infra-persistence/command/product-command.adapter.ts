import { Injectable } from '@nestjs/common';
import { TransactionHost } from '@nestjs-cls/transactional';
import { eq } from 'drizzle-orm';
import {
  constraintName,
  type WriteAdapter,
} from '../../../app/persistence.module';
import {
  productCategories,
  products,
  productVariants,
  productImages,
} from '../../../app/schema';
import type { Product } from '../../domain/product';
import type { ProductCommandPort } from '../../application/outbound/product-command.port';
import {
  ProductBrandMissing,
  ProductNameConflict,
} from '../../application/product.errors';

@Injectable()
export class ProductCommandAdapter implements ProductCommandPort {
  constructor(private readonly host: TransactionHost<WriteAdapter>) {}
  async lockCategory(id: string) {
    const db = this.host.tx;
    // 하위 분류 추가와 같은 행을 잠근 다음 새 스냅샷으로 자식 유무를 확인한다.
    const [category] = await db
      .select({ isActive: productCategories.isActive })
      .from(productCategories)
      .where(eq(productCategories.id, id))
      .for('share');
    if (!category) return null;
    const [child] = await db
      .select({ id: productCategories.id })
      .from(productCategories)
      .where(eq(productCategories.parentId, id))
      .limit(1);
    return { ...category, hasChildren: !!child };
  }
  async insert({ variants, images, ...row }: Product) {
    const db = this.host.tx;
    try {
      await db.insert(products).values(row);
    } catch (error) {
      if (constraintName(error, '23503') === 'products_brand_fk')
        throw new ProductBrandMissing();
      if (constraintName(error, '23505') === 'products_brand_name')
        throw new ProductNameConflict();
      throw error;
    }
    await db
      .insert(productVariants)
      .values(variants.map((v) => ({ ...v, productId: row.id })));
    await db
      .insert(productImages)
      .values(images.map((image) => ({ ...image, productId: row.id })));
  }
}
