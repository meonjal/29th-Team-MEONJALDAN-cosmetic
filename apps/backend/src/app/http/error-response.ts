import {
  Catch,
  HttpException,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { STATUS_CODES, type ServerResponse } from 'node:http';

@ApiSchema({ description: '요청 실패 원인과 필드별 수정 안내입니다.' })
export class ApiErrorDetail {
  @ApiProperty({
    description: '클라이언트의 오류 분기에 사용하는 코드입니다.',
    type: String,
    example: 'BRAND_NAME_CONFLICT',
  })
  code!: string;
  @ApiProperty({
    description: '사용자가 원인을 이해할 수 있는 설명입니다.',
    type: String,
  })
  message!: string;
  @ApiPropertyOptional({
    description:
      '입력 검증 오류가 있는 경우 필드 경로별 메시지 배열을 제공합니다.',
    type: 'object',
    additionalProperties: { type: 'array', items: { type: 'string' } },
  })
  fields?: Record<string, string[]>;
}

export class ApiHttpException extends HttpException {
  readonly detail: ApiErrorDetail;
  constructor(
    status: number,
    code: string,
    message: string,
    fields?: Record<string, string[]>,
  ) {
    super(message, status);
    this.detail = { code, message, ...(fields && { fields }) };
  }
}

export function replyError(
  host: ArgumentsHost,
  status: number,
  error: ApiErrorDetail,
) {
  const res = host.switchToHttp().getResponse<ServerResponse>();
  if (res.headersSent) {
    res.end();
    return;
  }
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify({ error }));
}

@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  constructor(private readonly captureException?: (error: unknown) => void) {}

  catch(error: unknown, host: ArgumentsHost) {
    if (error instanceof Error) this.captureException?.(error);
    if (error instanceof ApiHttpException) {
      replyError(host, error.getStatus(), error.detail);
      return;
    }
    const status =
      error instanceof HttpException
        ? error.getStatus()
        : error instanceof Error && 'statusCode' in error
          ? error.statusCode
          : undefined;
    if (
      typeof status === 'number' &&
      Number.isInteger(status) &&
      status >= 400 &&
      status < 500
    ) {
      const code =
        (
          {
            400: 'BAD_REQUEST',
            401: 'UNAUTHORIZED',
            403: 'FORBIDDEN',
            404: 'ROUTE_NOT_FOUND',
            413: 'PAYLOAD_TOO_LARGE',
          } as Record<number, string>
        )[status] ?? 'HTTP_CLIENT_ERROR';
      replyError(host, status, {
        code,
        message: STATUS_CODES[status] ?? '요청을 처리할 수 없습니다.',
      });
      return;
    }
    replyError(host, error instanceof HttpException ? error.getStatus() : 500, {
      code: 'INTERNAL_ERROR',
      message: '서버에서 요청을 처리하지 못했습니다.',
    });
  }
}
