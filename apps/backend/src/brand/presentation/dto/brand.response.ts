import { ApiResponse } from '../../../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';
@ApiSchema({ description: '상품 및 선호 브랜드 선택에 사용하는 브랜드입니다.' })
export class BrandResponse {
  @ApiProperty({
    description:
      '상품의 brandId 또는 프로필의 preferredBrandIds에 사용할 ID입니다.',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description: '목록과 상품에 표시하는 고유 브랜드명입니다.',
    example: '피치룸',
  })
  name!: string;
  @ApiProperty({
    description: '작은 값부터 노출하며 같은 값은 ID 순으로 정렬합니다.',
    example: 10,
  })
  sortOrder!: number;
}

@ApiSchema({ description: '관리자가 등록하거나 수정한 브랜드입니다.' })
export class BrandApiResponse extends ApiResponse(BrandResponse) {}
