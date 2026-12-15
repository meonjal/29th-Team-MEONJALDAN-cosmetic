import {
  Catch,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { replyError } from '../../app/http/error-response';
import {
  BrandNameConflict,
  BrandInUse,
  BrandNotFound,
  InvalidBrand,
} from '../application';

@Catch(BrandNameConflict, BrandInUse, BrandNotFound, InvalidBrand)
export class BrandErrorFilter implements ExceptionFilter {
  catch(
    error: BrandNameConflict | BrandInUse | BrandNotFound | InvalidBrand,
    host: ArgumentsHost,
  ) {
    let statusCode = HttpStatus.BAD_REQUEST;
    let code = 'BRAND_INVALID';
    let message = error.message;
    if (error instanceof BrandInUse) {
      code = 'BRAND_IN_USE';
      statusCode = HttpStatus.CONFLICT;
      message =
        '사용자가 선택했거나 상품이 등록된 브랜드는 삭제할 수 없습니다.';
    }
    if (error instanceof BrandNameConflict) {
      code = 'BRAND_NAME_CONFLICT';
      statusCode = HttpStatus.CONFLICT;
      message = '이미 사용 중인 브랜드 이름입니다.';
    }
    if (error instanceof BrandNotFound) {
      code = 'BRAND_NOT_FOUND';
      statusCode = HttpStatus.NOT_FOUND;
      message = '브랜드를 찾을 수 없습니다.';
    }
    replyError(host, statusCode, {
      code,
      message,
      ...(error instanceof InvalidBrand &&
        error.field && { fields: { [error.field]: [message] } }),
    });
  }
}
