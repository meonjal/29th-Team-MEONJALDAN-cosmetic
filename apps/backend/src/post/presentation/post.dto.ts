import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsObject,
  IsString,
  IsUUID,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiResponse } from '../../app/http/success-response';
const supplied = (_: unknown, v: unknown) => v !== undefined;
class ProductTagInput {
  @ValidateIf(supplied) @IsUUID('4') productVariantId?: string;
  @ValidateIf(supplied) @IsString() brandName?: string;
  @ValidateIf(supplied) @IsString() productName?: string;
  @ValidateIf(supplied) @IsString() variantName?: string;
}
export class CreatePostRequest {
  @ApiPropertyOptional({ maxLength: 2000 })
  @ValidateIf(supplied)
  @IsString()
  content?: string;
  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    minItems: 1,
    maxItems: 10,
    uniqueItems: true,
    description: '첫 번째 미디어가 대표입니다.',
  })
  @IsArray()
  @IsUUID('4', { each: true })
  mediaUploadIds!: string[];
  @ApiPropertyOptional({
    type: 'array',
    maxItems: 20,
    items: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['productVariantId'],
          properties: { productVariantId: { type: 'string', format: 'uuid' } },
        },
        {
          type: 'object',
          additionalProperties: false,
          required: ['brandName', 'productName'],
          properties: {
            brandName: { type: 'string', maxLength: 40 },
            productName: { type: 'string', maxLength: 200 },
            variantName: { type: 'string', maxLength: 100 },
          },
        },
      ],
    },
  })
  @ValidateIf(supplied)
  @IsArray()
  @IsObject({ each: true })
  @ValidateNested({ each: true })
  @Type(() => ProductTagInput)
  productTags?: ProductTagInput[];
}
class CreatedPost {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: String, format: 'date-time' }) createdAt!: Date;
}
export class CreatePostResponse extends ApiResponse(CreatedPost) {}
