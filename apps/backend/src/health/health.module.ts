import { DatabaseService } from '../database/database.service';
import { ReadyController } from './ready.controller';
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

@Module({
  providers: [DatabaseService],
  controllers: [HealthController, ReadyController],
})
export class HealthModule {}
