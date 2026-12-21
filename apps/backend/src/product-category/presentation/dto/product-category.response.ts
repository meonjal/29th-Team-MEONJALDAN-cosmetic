import { PRODUCT_TYPES, type ProductType } from '../../application';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { ApiResponse } from '../../../app/http/success-response';
@ApiSchema({ description: '상품 분류 트리를 구성하는 한 항목입니다.' })
class ProductCategoryResponse {
  @ApiProperty({ description: '분류 자체의 편집 버전', format: 'uuid' })
  version!: string;
  @ApiProperty({
    description: '모든 상위 분류와 현재 분류가 활성인 경우에만 참',
  })
  isEffectivelyActive!: boolean;
  @ApiProperty({ description: '상태와 무관하게 직접 연결된 상품 존재 여부' })
  hasProducts!: boolean;
  @ApiProperty({
    description:
      '하위 분류의 parentId 또는 상품의 categoryId에 사용할 ID입니다.',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description: '직속 상위 분류의 ID이며 최상위는 null입니다.',
    type: String,
    format: 'uuid',
    nullable: true,
  })
  parentId!: string | null;
  @ApiProperty({
    description: '최상위에서 결정되어 하위 분류가 상속한 상품 종류입니다.',
    enum: PRODUCT_TYPES,
    enumName: 'ProductType',
  })
  productType!: ProductType;
  @ApiProperty({ description: '현재 단계에서 표시할 분류명입니다.' })
  name!: string;
  @ApiProperty({ description: '같은 부모 아래에서 작은 값부터 표시합니다.' })
  sortOrder!: number;
  @ApiProperty({
    description: '활성 상태입니다. false이면 신규 상품을 등록할 수 없습니다.',
  })
  isActive!: boolean;
  @ApiProperty({
    description:
      '하위 분류가 없으면 true입니다. 활성 상태인 말단 분류에만 상품을 등록합니다.',
  })
  isLeaf!: boolean;
  @ApiProperty({
    description: '최상위 1부터 시작하여 최대 3인 단계 번호입니다.',
    minimum: 1,
    maximum: 3,
  })
  depth!: number;
}
@ApiSchema({ description: '방금 등록된 상품 분류와 계층 정보입니다.' })
export class ProductCategoryApiResponse extends ApiResponse(
  ProductCategoryResponse,
) {}
@ApiSchema({
  description: '부모 다음에 자식이 이어지는 평탄한 분류 목록입니다.',
})
export class ProductCategoryListResponse extends ApiResponse([
  ProductCategoryResponse,
]) {}
