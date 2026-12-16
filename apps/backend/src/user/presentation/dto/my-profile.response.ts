import { ApiResponse } from '../../../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';
import { InterestResponse } from '../../../interest/presentation/dto/interest.response';
import { BrandResponse } from '../../../brand/presentation/dto/brand.response';

@ApiSchema({ description: '현재 회원의 편집 가능한 프로필과 선택 정보입니다.' })
export class MyProfileResponse {
  @ApiProperty({
    description: '회원 별명입니다. 아직 설정하지 않았으면 null입니다.',
    type: String,
    nullable: true,
    example: '오늘의립',
  })
  nickname!: string | null;

  @ApiProperty({
    description: '대표 사진 표시용 URL입니다. 사진이 없으면 null입니다.',
    type: String,
    format: 'uri',
    nullable: true,
  })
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

  @ApiProperty({
    description: '선택한 관심사입니다. 미선택 시 빈 배열입니다.',
    type: InterestResponse,
    isArray: true,
  })
  interests!: InterestResponse[];

  @ApiProperty({
    description: '선호 브랜드 목록입니다. 미선택 시 빈 배열입니다.',
    type: BrandResponse,
    isArray: true,
  })
  preferredBrands!: BrandResponse[];
}

@ApiSchema({ description: '현재 로그인한 회원의 프로필 조회 결과입니다.' })
export class MyProfileApiResponse extends ApiResponse(MyProfileResponse) {}
