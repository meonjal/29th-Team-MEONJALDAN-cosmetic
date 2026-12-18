import { Injectable, Logger } from '@nestjs/common';
import { ObjectStoragePort } from '../../storage/application';
import { validProductImageKey } from '../domain/product';
import {
  CatalogError,
  type ListCatalogProductsUseCase,
  type GetCatalogProductUseCase,
  type ListCatalogProductVariantsUseCase,
  type ProductSearch,
  type VariantSearch,
} from './inbound/catalog.usecase';
import {
  ProductCatalogQueryPort,
  type ProductRow,
} from './outbound/product-catalog-query.port';

@Injectable()
export class CatalogService
  implements
    ListCatalogProductsUseCase,
    GetCatalogProductUseCase,
    ListCatalogProductVariantsUseCase
{
  constructor(
    private readonly query: ProductCatalogQueryPort,
    private readonly storage: ObjectStoragePort,
  ) {}
  async list(input: ProductSearch) {
    const { error, items } = await this.query.products(input);
    if (error) throw new CatalogError(error);
    const last = items[input.limit - 1];
    const next =
      items.length > input.limit ? { at: last.at, id: last.id } : null;
    const urls = new Map<string, Promise<string>>();
    const summaries = await Promise.all(
      items.slice(0, input.limit).map(async (row) => {
        const {
          id,
          name,
          brand,
          category,
          productType,
          variantCount,
          soleVariant,
        } = row;
        const coverImageUrl = await this.image(row, row.images[0]?.key, urls);
        return {
          id,
          name,
          brand,
          category,
          productType,
          variantCount,
          soleVariant,
          coverImageUrl,
        };
      }),
    );
    return { items: summaries, next };
  }
  async detail(id: string) {
    const {
      items: [row],
    } = await this.query.products({ query: '', limit: 1 }, id);
    if (!row) throw new CatalogError('CATALOG_PRODUCT_NOT_FOUND');
    const urls = new Map<string, Promise<string>>();
    const images = await Promise.all(
      row.images.map(async (image) => ({
        id: image.id,
        url: await this.image(row, image.key, urls),
      })),
    );
    const {
      name,
      brand,
      category,
      productType,
      variantCount,
      soleVariant,
      description,
      categoryPath,
    } = row;
    if (!images.length) Logger.error('상품 사진 누락: ' + id, 'CatalogService');
    return {
      id: row.id,
      name,
      brand,
      category,
      productType,
      variantCount,
      soleVariant,
      description,
      categoryPath,
      images,
      coverImageUrl: images[0]?.url ?? null,
    };
  }
  private image(
    row: ProductRow,
    key: string | undefined,
    urls: Map<string, Promise<string>>,
  ) {
    if (!key || !validProductImageKey(key)) {
      Logger.error('상품 사진 키 오류: ' + row.id, 'CatalogService');
      return null;
    }
    const url = urls.get(key) ?? this.storage.presignGet(key, 300);
    urls.set(key, url);
    return url;
  }
  async variants(input: VariantSearch) {
    const rows = await this.query.variants(input);
    if (!rows) throw new CatalogError('CATALOG_PRODUCT_NOT_FOUND');
    const last = rows[input.limit - 1];
    const next =
      rows.length > input.limit
        ? { sortOrder: last.sortOrder, id: last.id }
        : null;
    return {
      items: rows
        .slice(0, input.limit)
        .map(({ id, name, price, isDefault }) => ({
          id,
          name,
          price,
          isDefault,
        })),
      next,
    };
  }
}
