import { Module } from '@nestjs/common';
import { SessionPort } from './application/outbound/session.port';
import { SessionAdapter } from './infra-persistence/command/session.adapter';

@Module({
  providers: [{ provide: SessionPort, useClass: SessionAdapter }],
  exports: [SessionPort],
})
export class SessionModule {}
