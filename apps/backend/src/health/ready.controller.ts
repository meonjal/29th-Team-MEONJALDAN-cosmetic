import { ApiHttpException } from '../app/http/error-response';
import { Controller, Get, Header } from '@nestjs/common';
import {
  ApiOperation,
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { Database } from '../app/persistence.module';
import { DeploymentResponseDto, HealthResponseDto } from './health.dto';

@ApiTags('health')
@Controller()
export class ReadyController {
  constructor(private readonly database: Database) {}

  @Get('test')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: DeploymentResponseDto })
  @ApiServiceUnavailableResponse({ description: 'Database unavailable' })
  @ApiOperation({
    summary: '배포 버전 및 DB 연결 확인',
    description:
      'DB 연결을 확인한 뒤 실행 중인 빌드의 커밋을 반환합니다. 빌드 식별자가 없거나 유효하지 않으면 revision은 local입니다. 응답은 최상위 status와 revision으로 구성됩니다.',
  })
  async getDeploymentStatus(): Promise<DeploymentResponseDto> {
    const health = await this.getReadiness();
    const revision = process.env.BUILD_REVISION ?? '';
    return {
      ...health,
      revision: /^[0-9a-f]{40}$/.test(revision) ? revision : 'local',
    };
  }

  @Get('ready')
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiServiceUnavailableResponse({ description: 'Database unavailable' })
  @ApiOperation({
    summary: '데이터베이스 연결 확인',
    description:
      '애플리케이션의 연결 풀에서 DB 요청을 처리할 수 있는지 확인합니다. 성공하면 최상위 status가 ok이고 연결할 수 없으면 503을 반환합니다.',
  })
  async getReadiness(): Promise<HealthResponseDto> {
    if (!(await this.database.isReady().catch(() => false))) {
      throw new ApiHttpException(
        503,
        'DATABASE_UNAVAILABLE',
        'DB 연결이 필요합니다.',
      );
    }
    return { status: 'ok' };
  }
}
