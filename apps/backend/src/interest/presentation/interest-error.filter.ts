import {
  Catch,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { replyError } from '../../app/http/error-response';
import {
  InterestNameConflict,
  InterestInUse,
  InterestNotFound,
  InvalidInterest,
} from '../application';

@Catch(InterestNameConflict, InterestInUse, InterestNotFound, InvalidInterest)
export class InterestErrorFilter implements ExceptionFilter {
  catch(
    error:
      InterestNameConflict | InterestInUse | InterestNotFound | InvalidInterest,
    host: ArgumentsHost,
  ) {
    let statusCode = HttpStatus.BAD_REQUEST;
    let code = 'INTEREST_INVALID';
    let message = error.message;
    if (error instanceof InterestInUse) {
      code = 'INTEREST_IN_USE';
      statusCode = HttpStatus.CONFLICT;
      message = '프로필이나 게시글에서 사용 중인 관심사는 삭제할 수 없습니다.';
    }
    if (error instanceof InterestNameConflict) {
      code = 'INTEREST_NAME_CONFLICT';
      statusCode = HttpStatus.CONFLICT;
      message = '이미 사용 중인 관심사 이름입니다.';
    }
    if (error instanceof InterestNotFound) {
      code = 'INTEREST_NOT_FOUND';
      statusCode = HttpStatus.NOT_FOUND;
      message = '관심사를 찾을 수 없습니다.';
    }
    replyError(host, statusCode, {
      code,
      message,
      ...(error instanceof InvalidInterest &&
        error.field && { fields: { [error.field]: [message] } }),
    });
  }
}
