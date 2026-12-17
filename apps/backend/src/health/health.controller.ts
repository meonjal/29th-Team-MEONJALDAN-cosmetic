import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { HealthCheck, HealthCheckService } from '@nestjs/terminus';
import { ApiHttpException } from '../app/http/error-response';
import { DatabaseHealthIndicator } from './database.health-indicator';

@ApiExcludeController()
@Controller('health')
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly database: DatabaseHealthIndicator,
  ) {}

  @Get('liveness')
  @HealthCheck({ swaggerDocumentation: false })
  async liveness() {
    // 프로세스 생존 여부는 외부 의존성 장애와 분리한다.
    const { status } = await this.health.check([]);
    return { status };
  }

  @Get('readiness')
  @HealthCheck({ swaggerDocumentation: false })
  async readiness() {
    try {
      const { status } = await this.health.check([() => this.database.check()]);
      return { status };
    } catch (error) {
      if (!(error instanceof ServiceUnavailableException)) throw error;
      throw new ApiHttpException(
        503,
        'SERVICE_UNAVAILABLE',
        '서비스가 준비되지 않았습니다.',
      );
    }
  }
}
