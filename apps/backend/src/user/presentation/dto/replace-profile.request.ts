import { ApiSchema, ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ArrayMinSize,
  ArrayMaxSize,
  IsArray,
  ValidateIf,
  IsString,
  IsUUID,
  Matches,
} from 'class-validator';

@ApiSchema({
  description:
    '별명, 관심사와 사진을 교체합니다. 사진 입력 방식은 정확히 하나만 선택합니다.',
})
export class ReplaceProfileRequest {
  @ApiProperty({
    example: '오늘의립',
    description:
      '한글·영문·숫자만 허용하며 영문 대소문자 구분 없이 중복을 검사합니다.',
    pattern: '^[가-힣a-zA-Z0-9]{2,12}$',
    minLength: 2,
    maxLength: 12,
  })
  @Matches(/^[가-힣a-zA-Z0-9]{2,12}$/)
  nickname!: string;
  @ApiPropertyOptional({
    deprecated: true,
    description:
      '기존 클라이언트용 대표 이미지. profileImageUrls와 함께 보낼 수 없습니다.',
    format: 'uri',
    example: 'https://cdn.example.com/profile/photo.jpg',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsString()
  profileImageUrl?: string;

  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'string', format: 'uri' },
    maxItems: 5,
    description:
      '입력 순서대로 전체 교체. 첫 사진이 대표이며 빈 배열은 전체 삭제. 다른 사진 입력과 함께 보낼 수 없습니다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  profileImageUrls?: string[];

  @ApiPropertyOptional({
    type: [String],
    maxItems: 5,
    uniqueItems: true,
    description:
      '본인이 업로드한 비공개 사진 키. 첫 키가 대표 사진이며 빈 배열은 전체 해제한다. 다른 사진 입력과 함께 보낼 수 없다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  profileImageObjectKeys?: string[];
  @ApiProperty({
    description:
      '저장할 전체 관심사 ID 목록입니다. 서로 다른 항목을 한 개 이상 보내세요.',
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    minItems: 1,
    uniqueItems: true,
  })
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  interestIds!: string[];
  @ApiPropertyOptional({
    type: 'array',
    items: { type: 'string', format: 'uuid' },
    uniqueItems: true,
    description:
      '전체 선호 브랜드 ID. 생략하면 기존 선택을 유지하고 빈 배열이면 모두 해제한다.',
  })
  @ValidateIf((_, value) => value !== undefined)
  @IsArray()
  @IsUUID('4', { each: true })
  preferredBrandIds?: string[];
}
