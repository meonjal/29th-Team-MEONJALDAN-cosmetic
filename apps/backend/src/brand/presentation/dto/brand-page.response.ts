import { ApiSchema } from '@nestjs/swagger';
import { CursorPageResponse } from '../../../app/http/success-response';
import { BrandResponse } from './brand.response';
@ApiSchema({ description: '브랜드 검색 결과와 다음 페이지 커서입니다.' })
export class BrandPageResponse extends CursorPageResponse(BrandResponse) {}
