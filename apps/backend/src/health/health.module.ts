import { PersistenceModule } from '../app/persistence.module';
import { ReadyController } from './ready.controller';
import { Module } from '@nestjs/common';
import { HealthController } from './health.controller';

@Module({
  imports: [PersistenceModule],
  controllers: [HealthController, ReadyController],
})
export class HealthModule {}
