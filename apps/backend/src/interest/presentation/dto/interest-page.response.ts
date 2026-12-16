import { ApiSchema } from '@nestjs/swagger';
import { OffsetPageResponse } from '../../../app/http/success-response';
import { InterestResponse } from './interest.response';
@ApiSchema({ description: '전체 관심사 중 요청한 범위와 전체 개수입니다.' })
export class InterestPageResponse extends OffsetPageResponse(
  InterestResponse,
) {}
