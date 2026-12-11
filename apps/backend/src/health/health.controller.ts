import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { HealthApiResponse } from './health.dto';

@ApiTags('health')
@Controller('health')
export class HealthController {
  @Get()
  @ApiOkResponse({ type: HealthApiResponse })
  getHealth(): HealthApiResponse {
    return { data: { status: 'ok' } };
  }
}
