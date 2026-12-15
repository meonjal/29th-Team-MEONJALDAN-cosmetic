import {
  Catch,
  HttpStatus,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { replyError } from '../../app/http/error-response';
import { InvalidSampleInput, SampleNotFound } from '../application';

@Catch(InvalidSampleInput, SampleNotFound)
export class SampleErrorFilter implements ExceptionFilter {
  catch(error: InvalidSampleInput | SampleNotFound, host: ArgumentsHost) {
    const missing = error instanceof SampleNotFound;
    const statusCode = missing ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
    const message = missing ? '샘플을 찾을 수 없습니다.' : error.message;
    replyError(host, statusCode, {
      code: missing ? 'SAMPLE_NOT_FOUND' : 'SAMPLE_INVALID',
      message,
      ...(error instanceof InvalidSampleInput &&
        error.field && { fields: { [error.field]: [message] } }),
    });
  }
}
