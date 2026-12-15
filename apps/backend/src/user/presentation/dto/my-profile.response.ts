import { ApiResponse } from '../../../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';
import { InterestResponse } from '../../../interest/presentation/dto/interest.response';
import { BrandResponse } from '../../../brand/presentation/dto/brand.response';

export class MyProfileResponse {
  @ApiProperty({ type: String, nullable: true, example: '오늘의립' })
  nickname!: string | null;

  @ApiProperty({ type: String, format: 'uri', nullable: true })
  profileImageUrl!: string | null;

  @ApiProperty({
    type: 'array',
    items: { type: 'string', format: 'uri' },
    maxItems: 5,
    description: '저장 순서의 프로필 사진. 첫 사진이 대표 이미지입니다.',
  })
  profileImageUrls!: string[];
  @ApiProperty({
    type: [String],
    maxItems: 5,
    description:
      '다시 편집할 때 사용할 비공개 사진 키. 기존 외부 URL 사진에는 키가 없다.',
  })
  profileImageObjectKeys!: string[];

  @ApiProperty({ type: InterestResponse, isArray: true })
  interests!: InterestResponse[];

  @ApiProperty({ type: BrandResponse, isArray: true })
  preferredBrands!: BrandResponse[];
}

export class MyProfileApiResponse extends ApiResponse(MyProfileResponse) {}
