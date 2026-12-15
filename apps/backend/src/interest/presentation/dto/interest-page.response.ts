import { OffsetPageResponse } from '../../../app/http/success-response';
import { InterestResponse } from './interest.response';
export class InterestPageResponse extends OffsetPageResponse(
  InterestResponse,
) {}
