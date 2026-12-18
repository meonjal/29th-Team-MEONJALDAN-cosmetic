import { applyDecorators, Controller } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

export const adminOnly = Reflector.createDecorator<boolean>();

// 통합 앱에서는 같은 리소스의 사용자 조회와 관리자 변경 경로가 겹친다.
export function AdminEndpoint(path: string) {
  return applyDecorators(Controller(path), adminOnly(true));
}
