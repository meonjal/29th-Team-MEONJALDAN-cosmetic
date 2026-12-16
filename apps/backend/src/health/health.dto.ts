import { ApiResponse } from '../app/http/success-response';
import { ApiSchema, ApiProperty } from '@nestjs/swagger';

@ApiSchema({ description: '상태 확인에 성공한 서버의 응답 값입니다.' })
export class HealthResponseDto {
  @ApiProperty({
    description:
      '정상 응답 시 ok입니다. 준비 상태 확인에서는 DB 연결 성공을 포함합니다.',
    example: 'ok',
  })
  status!: 'ok';
}

@ApiSchema({ description: 'DB 연결 상태와 실행 중인 백엔드 빌드 정보입니다.' })
export class DeploymentResponseDto extends HealthResponseDto {
  @ApiProperty({
    description:
      '실행 중인 이미지의 Git 커밋 SHA입니다. 유효한 값이 없으면 local입니다.',
  })
  revision!: string;
}
@ApiSchema({ description: 'DB와 독립적인 프로세스 응답 확인 결과입니다.' })
export class HealthApiResponse extends ApiResponse(HealthResponseDto) {}
