import {
  Catch,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { replyError } from '../../app/http/error-response';
import {
  CategoryConflict,
  CategoryMissing,
  InvalidProductCategory,
  CategoryParentMissing,
  CategoryParentUnavailable,
  CategoryNameConflict,
} from '../application';
@Catch(
  CategoryConflict,
  CategoryMissing,
  InvalidProductCategory,
  CategoryParentMissing,
  CategoryParentUnavailable,
  CategoryNameConflict,
)
export class ProductCategoryErrorFilter implements ExceptionFilter {
  catch(
    error:
      | CategoryConflict
      | CategoryMissing
      | InvalidProductCategory
      | CategoryParentMissing
      | CategoryParentUnavailable
      | CategoryNameConflict,
    host: ArgumentsHost,
  ) {
    if (error instanceof CategoryMissing)
      return replyError(host, 404, {
        code: 'CATEGORY_NOT_FOUND',
        message: '분류를 찾을 수 없습니다.',
      });
    if (error instanceof CategoryConflict)
      return replyError(host, 409, {
        code: error.code,
        message: error.message,
      });
    if (error instanceof CategoryParentMissing)
      return replyError(host, 404, {
        code: 'CATEGORY_PARENT_NOT_FOUND',
        message: '상위 카테고리를 찾을 수 없습니다.',
      });
    if (error instanceof CategoryParentUnavailable)
      return replyError(host, 409, {
        code: 'CATEGORY_PARENT_UNAVAILABLE',
        message:
          '비활성, 3단계 또는 상품이 있는 카테고리에는 하위 분류를 추가할 수 없습니다.',
      });
    if (error instanceof CategoryNameConflict)
      return replyError(host, 409, {
        code: 'CATEGORY_NAME_CONFLICT',
        message: '같은 상위 분류에 동일한 이름이 있습니다.',
      });
    replyError(host, 400, {
      code: 'PRODUCT_CATEGORY_INVALID',
      message: error.message,
    });
  }
}
