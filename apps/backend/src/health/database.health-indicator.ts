import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { Database } from '../app/persistence.module';

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    private readonly database: Database,
    private readonly indicators: HealthIndicatorService,
  ) {}

  async check() {
    const indicator = this.indicators.check('postgres');
    const ready = await this.database.isReady().catch(() => false);
    return ready ? indicator.up() : indicator.down();
  }
}
