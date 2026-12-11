import { ParseUUIDPipe, ValidationPipe } from '@nestjs/common';
import type { ValidationError } from 'class-validator';
import { ApiHttpException } from './error-response';

function validationException(fields: Record<string, string[]>) {
  return new ApiHttpException(
    400,
    'VALIDATION_FAILED',
    '입력값을 확인하세요.',
    fields,
  );
}

export function requestValidationPipe() {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    validationError: { target: false, value: false },
    exceptionFactory(errors: ValidationError[]) {
      const fields: Record<string, string[]> = Object.create(null);
      function collect(items: ValidationError[], parent: string) {
        for (const item of items) {
          const path = parent ? parent + '.' + item.property : item.property;
          if (item.constraints) fields[path] = Object.values(item.constraints);
          if (item.children) collect(item.children, path);
        }
      }
      collect(errors, '');
      return validationException(fields);
    },
  });
}
export function uuidParam(field: string) {
  return new ParseUUIDPipe({
    version: '4',
    exceptionFactory: () =>
      validationException({ [field]: ['올바른 UUID가 필요합니다.'] }),
  });
}
