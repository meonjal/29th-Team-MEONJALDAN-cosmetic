import {
  Controller,
  Get,
  Header,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiOkResponse,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { DatabaseService } from '../database/database.service';
import { HealthResponseDto } from './health.dto';

@ApiTags('health')
@Controller('ready')
export class ReadyController {
  constructor(private readonly database: DatabaseService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @ApiOkResponse({ type: HealthResponseDto })
  @ApiServiceUnavailableResponse({ description: 'Database unavailable' })
  async getReadiness(): Promise<HealthResponseDto> {
    if (!(await this.database.isReady().catch(() => false))) {
      throw new ServiceUnavailableException();
    }
    return { status: 'ok' };
  }
}
