import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsArray,
  IsObject,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiResponse } from '../../app/http/success-response';
const supplied = (_: unknown, v: unknown) => v !== undefined;
class PlacementInput {
  @IsUUID('4') mediaUploadId!: string;
  @IsNumber() x!: number;
  @IsNumber() y!: number;
}
const coordinate = {
  type: 'number',
  minimum: 0,
  maximum: 1,
  multipleOf: 0.000001,
};
const placement = {
  description:
    '첨부 사진 한 장의 위치입니다. 왼쪽 위가 (0,0), 오른쪽 아래가 (1,1)입니다. 미지정 시 생략하거나 null을 보냅니다.',
  type: 'object',
  nullable: true,
  additionalProperties: false,
  required: ['mediaUploadId', 'x', 'y'],
  properties: {
    mediaUploadId: { type: 'string', format: 'uuid' },
    x: coordinate,
    y: coordinate,
  },
};
class ProductTagInput {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => PlacementInput)
  placement?: PlacementInput | null;
  @ValidateIf(supplied) @IsUUID('4') productVariantId?: string;
  @ValidateIf(supplied) @IsString() brandName?: string;
  @ValidateIf(supplied) @IsString() productName?: string;
  @ValidateIf(supplied) @IsString() variantName?: string;
}
@ApiSchema({
  description:
    '검증된 미디어와 선택적인 본문 및 상품 태그로 게시글을 작성합니다.',
})
export class CreatePostRequest {
  @ApiPropertyOptional({
    description:
      '본문은 앞뒤 공백 제거 후 최대 500자입니다. 생략하거나 공백만 입력하면 본문 없이 작성합니다.',
    maxLength: 500,
  })
  @ValidateIf(supplied)
  @IsString()
  content?: string;
  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    minItems: 1,
    maxItems: 5,
    uniqueItems: true,
    description:
      '본인이 검증을 마친 READY 업로드 ID입니다. 영상은 10초 이내 1개까지 허용합니다. 입력 순서를 유지하며 첫 미디어가 대표입니다.',
  })
  @IsArray()
  @IsUUID('4', { each: true })
  mediaUploadIds!: string[];

  @ApiProperty({
    description:
      '관심사 목록에서 선택한 게시글 주제 ID입니다. 중복 없이 1개 이상 선택하세요.',
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    minItems: 1,
    uniqueItems: true,
  })
  @IsArray()
  @IsUUID('4', { each: true })
  topicIds!: string[];

  @ApiPropertyOptional({
    description:
      '표시 순서대로 최대 20개를 보냅니다. 등록 옵션 ID와 직접 입력한 명칭은 한 항목에 함께 보낼 수 없습니다.',
    type: 'array',
    maxItems: 20,
    items: {
      oneOf: [
        {
          type: 'object',
          additionalProperties: false,
          required: ['productVariantId'],
          description: '등록 상품은 옵션 ID와 선택적인 사진 위치를 보냅니다.',
          properties: {
            placement,
            productVariantId: {
              description: '활성 상품에 속한 활성 옵션 ID입니다.',
              type: 'string',
              format: 'uuid',
            },
          },
        },
        {
          type: 'object',
          additionalProperties: false,
          description:
            '직접 입력한 상품은 게시글에만 저장하며 상품 마스터를 생성하지 않습니다.',
          required: ['brandName', 'productName'],
          properties: {
            placement,
            brandName: {
              description: '직접 입력한 브랜드명입니다.',
              minLength: 1,
              type: 'string',
              maxLength: 40,
            },
            productName: {
              description: '직접 입력한 상품명입니다.',
              minLength: 1,
              type: 'string',
              maxLength: 200,
            },
            variantName: {
              description: '색상이나 용량 등이 없으면 생략하세요.',
              minLength: 1,
              type: 'string',
              maxLength: 100,
            },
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
@ApiSchema({ description: '새 게시글의 식별자와 작성 시각입니다.' })
class CreatedPost {
  @ApiProperty({ description: '작성된 게시글 ID입니다.', format: 'uuid' })
  id!: string;
  @ApiProperty({
    description: '게시글 작성 시각입니다. ISO 8601 형식으로 반환합니다.',
    type: String,
    format: 'date-time',
  })
  createdAt!: Date;
}
@ApiSchema({
  description: '게시글과 첨부 및 상품 태그 저장을 완료한 결과입니다.',
})
export class CreatePostResponse extends ApiResponse(CreatedPost) {}
