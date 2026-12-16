import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
export class CreateProductCategoryRequest {
  @ApiProperty({ example: '틴트', maxLength: 100 }) @IsString() name!: string;
  @ApiPropertyOptional({
    type: String,
    format: 'uuid',
    nullable: true,
    description: '미지정 시 대분류',
  })
  @IsOptional()
  @IsUUID('4')
  parentId?: string | null;
  @ApiPropertyOptional({ minimum: 0, maximum: 2147483647, default: 1000 })
  @ValidateIf((_, v) => v !== undefined)
  @IsInt()
  @Min(0)
  @Max(2147483647)
  sortOrder?: number;
}
