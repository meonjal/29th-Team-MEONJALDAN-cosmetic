import { Module } from '@nestjs/common';
import { ErrorShipper, errorTarget } from './error-shipper';
import { LogShipper, logTarget } from './log-shipper';

@Module({
  providers: [
    {
      provide: LogShipper,
      useFactory: () => new LogShipper(logTarget(process.env)),
    },
    {
      provide: ErrorShipper,
      useFactory: () => new ErrorShipper(errorTarget(process.env)),
    },
  ],
  exports: [LogShipper, ErrorShipper],
})
export class LoggingModule {}
