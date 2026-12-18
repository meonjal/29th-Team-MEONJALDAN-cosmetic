import {
  Injectable,
  Logger,
  type OnApplicationBootstrap,
  type OnModuleDestroy,
} from '@nestjs/common';
import { Database } from './persistence.module';
import { auditSql } from './integrity';

@Injectable()
export class IntegrityMonitor
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private timer?: NodeJS.Timeout;
  private running?: Promise<void>;
  constructor(private readonly db: Database) {}
  onApplicationBootstrap() {
    if (!this.db.configured || process.env.NODE_ENV !== 'production') return;
    const start = () => {
      this.running ??= this.inspect().finally(() => {
        this.running = undefined;
      });
    };
    start();
    this.timer = setInterval(start, 86400000);
    this.timer.unref();
  }
  async inspect() {
    try {
      const result = await this.db.client.$client.query<{
        rule: string;
        violations: number;
      }>(auditSql);
      const failures = result.rows.filter((row) => row.violations > 0);
      if (failures.length) {
        Logger.error(
          '참조 무결성 위반 ' +
            failures.map((row) => row.rule + '=' + row.violations).join(', '),
          'IntegrityMonitor',
        );
      } else Logger.log('참조 무결성 검사 통과', 'IntegrityMonitor');
    } catch {
      Logger.error('참조 무결성 검사 실행 실패', 'IntegrityMonitor');
    }
  }
  async onModuleDestroy() {
    clearInterval(this.timer);
    await this.running;
  }
}
