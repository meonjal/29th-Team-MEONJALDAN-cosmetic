import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { ApiResponse } from '../../../app/http/success-response';
@ApiSchema({ description: '등록 상품에 속한 개별 태그 선택 단위입니다.' })
export class ProductVariantResponse {
  @ApiProperty({
    description: '게시글 등록 시 productVariantId에 사용할 옵션 ID입니다.',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description:
      '색상이나 용량 등 옵션 표시명입니다. 기본 옵션은 기본으로 저장합니다.',
  })
  name!: string;
  @ApiProperty({
    description: '옵션 가격(원). null은 가격 미입력이고 0원과 구분됩니다.',
    type: Number,
    nullable: true,
  })
  price!: number | null;
  @ApiProperty({
    description:
      '별도 옵션이 없는 상품에 자동 생성한 단일 옵션이면 true입니다.',
  })
  isDefault!: boolean;
  @ApiProperty({ description: '옵션 입력 순서로 0부터 시작합니다.' })
  sortOrder!: number;
}
@ApiSchema({ description: '상품에 연결된 이미지의 위치와 순서입니다.' })
class ProductImageResponse {
  @ApiProperty({
    description: '상품 이미지 등록 건의 식별자입니다.',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description:
      '상품 이미지의 저장소 키입니다. 직접 접근 URL로 사용할 수 없습니다.',
  })
  objectKey!: string;
  @ApiProperty({
    description: '0부터 시작하는 이미지 순서입니다. 0이 대표 이미지입니다.',
  })
  sortOrder!: number;
}
@ApiSchema({ description: '상품 마스터와 함께 생성된 옵션 및 이미지입니다.' })
class ProductResponse {
  @ApiProperty({
    description:
      '상품 마스터 ID입니다. 태그 시에는 variants의 id를 사용하세요.',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description: '상품을 등록한 브랜드 ID입니다.',
    format: 'uuid',
  })
  brandId!: string;
  @ApiProperty({
    description: '등록 시 선택한 최하위 분류 ID입니다.',
    format: 'uuid',
  })
  categoryId!: string;
  @ApiProperty({ description: '브랜드 내 상품명입니다.' }) name!: string;
  @ApiProperty({
    description: '상품 설명이 없으면 null입니다.',
    type: String,
    nullable: true,
  })
  description!: string | null;
  @ApiProperty({
    description:
      '입력 순서로 등록된 옵션 목록입니다. 옵션 없는 상품도 기본 옵션을 포함합니다.',
    type: [ProductVariantResponse],
  })
  variants!: readonly ProductVariantResponse[];
  @ApiProperty({
    description: '등록 순서로 나열한 상품 이미지입니다.',
    type: [ProductImageResponse],
  })
  images!: readonly ProductImageResponse[];
}
@ApiSchema({ description: '상품과 옵션 및 이미지 등록 결과입니다.' })
export class ProductApiResponse extends ApiResponse(ProductResponse) {}

@ApiSchema({
  description: '상품 이미지 업로드 주소와 등록에 필요한 파일 키입니다.',
})
class ProductUploadResponse {
  @ApiProperty({
    description:
      'PUT 성공 후 상품 등록의 images[].objectKey에 넣을 저장소 키입니다.',
  })
  objectKey!: string;
  @ApiProperty({
    description: '상품 이미지 바이너리를 직접 PUT할 서명 URL입니다.',
  })
  uploadUrl!: string;
  @ApiProperty({ description: 'URL 발급부터 만료까지의 시간(초)입니다.' })
  expiresInSeconds!: number;
}
@ApiSchema({ description: '상품 이미지용 PUT URL 발급 결과입니다.' })
export class ProductUploadApiResponse extends ApiResponse(
  ProductUploadResponse,
) {}
