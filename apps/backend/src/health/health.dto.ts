import { ApiResponse } from '../app/http/success-response';
import { ApiProperty } from '@nestjs/swagger';

export class HealthResponseDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';
}

export class DeploymentResponseDto extends HealthResponseDto {
  @ApiProperty({
    description: 'Git commit of the deployed backend image or local',
  })
  revision!: string;
}
export class HealthApiResponse extends ApiResponse(HealthResponseDto) {}
