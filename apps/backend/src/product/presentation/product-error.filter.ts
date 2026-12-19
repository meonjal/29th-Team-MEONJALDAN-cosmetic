import { StorageUnavailable } from '../../storage/application';
import {
  Catch,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { replyError } from '../../app/http/error-response';
import {
  InvalidEdit,
  ProductMissing,
  ProductEditConflict,
  InvalidProduct,
  ProductBrandMissing,
  ProductCategoryMissing,
  ProductCategoryUnavailable,
  ProductNameConflict,
} from '../application';
@Catch(
  StorageUnavailable,
  ProductMissing,
  ProductEditConflict,
  InvalidProduct,
  ProductBrandMissing,
  ProductCategoryMissing,
  ProductCategoryUnavailable,
  ProductNameConflict,
)
export class ProductErrorFilter implements ExceptionFilter {
  catch(
    error:
      | StorageUnavailable
      | ProductMissing
      | ProductEditConflict
      | InvalidProduct
      | ProductBrandMissing
      | ProductCategoryMissing
      | ProductCategoryUnavailable
      | ProductNameConflict,
    host: ArgumentsHost,
  ) {
    if (error instanceof ProductMissing)
      return replyError(host, 404, {
        code: 'PRODUCT_NOT_FOUND',
        message: '상품을 찾을 수 없습니다.',
      });
    if (error instanceof ProductEditConflict)
      return replyError(host, 409, {
        code: error.code,
        message: error.message,
      });
    if (error instanceof InvalidEdit)
      return replyError(host, 400, {
        code: 'PRODUCT_INVALID',
        message: error.message,
        fields: { [error.field]: [error.message] },
      });
    if (error instanceof StorageUnavailable)
      return replyError(host, 503, {
        code: 'STORAGE_UNAVAILABLE',
        message: '상품 이미지 저장소를 사용할 수 없습니다.',
      });
    if (error instanceof ProductBrandMissing)
      return replyError(host, 404, {
        code: 'BRAND_NOT_FOUND',
        message: '브랜드를 찾을 수 없습니다.',
      });
    if (error instanceof ProductCategoryMissing)
      return replyError(host, 404, {
        code: 'PRODUCT_CATEGORY_NOT_FOUND',
        message: '상품 카테고리를 찾을 수 없습니다.',
      });
    if (error instanceof ProductCategoryUnavailable)
      return replyError(host, 409, {
        code: 'PRODUCT_CATEGORY_UNAVAILABLE',
        message: '활성 최하위 카테고리만 선택할 수 있습니다.',
      });
    if (error instanceof ProductNameConflict)
      return replyError(host, 409, {
        code: 'PRODUCT_NAME_CONFLICT',
        message: '동일 브랜드에 같은 상품명이 있습니다.',
      });
    replyError(host, 400, { code: 'PRODUCT_INVALID', message: error.message });
  }
}
