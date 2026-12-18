import { Module } from '@nestjs/common';
import { LogShipper, logIngestConfig } from './log-shipper';

@Module({
  providers: [
    {
      provide: LogShipper,
      useFactory: () => new LogShipper(logIngestConfig(process.env)),
    },
  ],
  exports: [LogShipper],
})
export class LoggingModule {}
