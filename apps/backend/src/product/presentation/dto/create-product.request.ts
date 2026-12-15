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
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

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
export class ProductImageRequest {
  @ApiProperty({ example: 'products/cream/front.webp' })
  @IsString()
  objectKey!: string;
}
export class CreateProductRequest {
  @ApiProperty({ format: 'uuid' }) @IsUUID('4') brandId!: string;
  @ApiProperty({ format: 'uuid', description: '활성 최하위 카테고리 ID' })
  @IsUUID('4')
  categoryId!: string;
  @ApiProperty({ example: '수분 크림', maxLength: 200 })
  @IsString()
  name!: string;
  @ApiPropertyOptional()
  @ValidateIf((_, v) => v !== undefined)
  @IsString()
  description?: string;
  @ApiProperty({ type: [ProductVariantRequest], minItems: 1, maxItems: 500 })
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

export class ProductUploadRequest {
  @ApiProperty({
    example: 'image/webp',
    enum: ['image/jpeg', 'image/png', 'image/webp'],
  })
  @IsString()
  contentType!: string;
  @ApiProperty({ minimum: 1, maximum: 10485760 })
  @IsInt()
  @Min(1)
  @Max(10485760)
  contentLength!: number;
}
