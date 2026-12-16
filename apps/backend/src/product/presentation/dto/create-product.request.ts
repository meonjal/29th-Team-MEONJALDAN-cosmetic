import { Type } from 'class-transformer';
import {
  ArrayNotEmpty,
  IsArray,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

@ApiSchema({
  description: '색상, 호수, 용량 등 게시글에 태그할 수 있는 옵션 한 개입니다.',
})
export class ProductVariantRequest {
  @ApiPropertyOptional({
    example: '21호',
    description: '단일 항목에서 생략하면 기본 옵션을 생성합니다.',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  name?: string;
  @ApiPropertyOptional({
    type: Number,
    nullable: true,
    minimum: 0,
    maximum: 2147483647,
    example: 25000,
    description: '원 단위 정가. 미정이면 null',
  })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(2147483647)
  price?: number | null;
}
@ApiSchema({ description: '상품에 연결할 업로드 완료 이미지입니다.' })
export class ProductImageRequest {
  @ApiProperty({
    description:
      '상품 이미지 업로드 API에서 받은 키입니다. 중복 키나 서명 URL을 보내지 마세요.',
    example: 'products/cream/front.webp',
  })
  @IsString()
  objectKey!: string;
}
@ApiSchema({
  description: '브랜드와 분류에 속한 상품, 옵션과 이미지를 함께 등록합니다.',
})
export class CreateProductRequest {
  @ApiProperty({
    description: '브랜드 검색에서 선택한 기존 브랜드 ID입니다.',
    format: 'uuid',
  })
  @IsUUID('4')
  brandId!: string;
  @ApiProperty({ format: 'uuid', description: '활성 최하위 카테고리 ID' })
  @IsUUID('4')
  categoryId!: string;
  @ApiProperty({
    description: '해당 브랜드에서 고유한 상품명입니다.',
    example: '수분 크림',
    maxLength: 200,
  })
  @IsString()
  name!: string;
  @ApiPropertyOptional({
    description:
      '상품 추가 설명입니다. 생략하거나 공백만 보내면 null로 저장합니다.',
  })
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  description?: string;
  @ApiProperty({
    description:
      '옵션은 1~500개입니다. 여러 개를 보낼 때는 각각 다른 이름을 지정하세요.',
    type: [ProductVariantRequest],
    minItems: 1,
    maxItems: 500,
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ProductVariantRequest)
  variants!: ProductVariantRequest[];
  @ApiProperty({
    type: [ProductImageRequest],
    minItems: 1,
    maxItems: 20,
    description: '첫 이미지가 대표 이미지입니다.',
  })
  @IsArray()
  @ArrayNotEmpty()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ProductImageRequest)
  images!: ProductImageRequest[];
}

@ApiSchema({ description: '상품 이미지 한 장에 대한 서명 URL 요청입니다.' })
export class ProductUploadRequest {
  @ApiProperty({
    description: 'PUT 시 그대로 사용할 JPEG, PNG 또는 WebP의 MIME 유형입니다.',
    example: 'image/webp',
    enum: ['image/jpeg', 'image/png', 'image/webp'],
  })
  @IsString()
  contentType!: string;
  @ApiProperty({
    description: '실제 파일 크기(바이트). 최대 10 MiB입니다.',
    minimum: 1,
    maximum: 10485760,
  })
  @IsInt()
  @Min(1)
  @Max(10485760)
  contentLength!: number;
}
