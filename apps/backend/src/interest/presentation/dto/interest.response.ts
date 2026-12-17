import { ApiResponse } from '../../../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';
@ApiSchema({
  description: '프로필 관심사와 게시글 주제로 쓰이는 항목 한 건입니다.',
})
export class InterestResponse {
  @ApiProperty({
    description:
      '프로필의 interestIds 또는 게시글의 topicIds에 넣을 관심사 ID입니다.',
    format: 'uuid',
  })
  id!: string;
  @ApiProperty({
    description: '회원에게 표시할 관심사 이름입니다.',
    example: '립',
  })
  name!: string;
  @ApiProperty({
    description: '값이 작을수록 앞에 표시하며 같으면 ID 순으로 정렬합니다.',
    example: 10,
  })
  sortOrder!: number;
}

@ApiSchema({ description: '현재 회원이 선택한 관심사만 반환하는 목록입니다.' })
export class MyInterestsApiResponse extends ApiResponse([InterestResponse]) {}

@ApiSchema({ description: '관리자가 등록하거나 수정한 관심사입니다.' })
export class InterestApiResponse extends ApiResponse(InterestResponse) {}
