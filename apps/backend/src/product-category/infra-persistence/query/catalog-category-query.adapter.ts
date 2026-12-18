import { Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';
import { catalogCategories } from '../../../app/catalog-categories';
import { Database } from '../../../app/persistence.module';
import type { CatalogCategory, ProductType } from '../../application';
import type { CatalogCategoryQueryPort } from '../../application/outbound/catalog-category-query.port';
@Injectable()
export class CatalogCategoryQueryAdapter implements CatalogCategoryQueryPort {
  constructor(private readonly db: Database) {}
  async find(productType?: ProductType) {
    const result = await this.db.client
      .execute<CatalogCategory>(sql`${catalogCategories}
 SELECT id,name,parent_id AS "parentId",product_type AS "productType",cardinality(ids) AS depth,leaf AS "isLeaf"
 FROM catalog_categories ${productType ? sql`WHERE product_type=${productType}` : sql``}
 ORDER BY sort_order,id`);
    return result.rows;
  }
}
